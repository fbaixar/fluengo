#!/bin/sh
# Troca o banco atual pelo conteúdo de um backup.
# Uso: sh infra/restore.sh [--sim] [--sem-copia] caminho/do/arquivo.dump
#   --sim        não pede para digitar RESTAURAR.
#   --sem-copia  se não der para copiar o banco atual (ilegível), segue mesmo assim.
#                Sempre pede para digitar SEM COPIA.
set -eu

infra=$(cd "$(dirname "$0")" && pwd)

usage() {
  echo 'Uso: sh infra/restore.sh [--sim] [--sem-copia] arquivo.dump' >&2
  exit 2
}
confirmed=
without_copy=
while [ $# -gt 0 ]; do
  case $1 in
    --sim) confirmed=1 ;;
    --sem-copia) without_copy=1 ;;
    -*) usage ;;
    *) break ;;
  esac
  shift
done
[ $# = 1 ] || usage
file=$1

. "$infra/lib.sh"
[ -f "$file" ] && [ -s "$file" ] || die "arquivo não encontrado ou vazio: $file"

compose up -d --wait db </dev/null
check_dump "$file" || die 'o arquivo não é um backup válido; nada foi alterado'

# $1 = o que precisa ser digitado.
confirm() {
  printf 'Digite %s para continuar: ' "$1"
  read -r answer || answer=
  [ "$answer" = "$1" ] || die 'restauração cancelada; nada foi alterado'
}
if [ -z "$confirmed" ]; then
  echo "Os dados atuais serão trocados pelos de: $file"
  confirm RESTAURAR
fi
if [ -n "$without_copy" ]; then
  echo 'ATENÇÃO: se o banco atual não puder ser copiado, os dados dele serão perdidos.'
  confirm 'SEM COPIA'
fi

start_api() { compose up -d --wait --wait-timeout 120 api </dev/null; }

# $1 = arquivo destino; $2 = consulta SELECT. O COPY preserva nulos, aspas e acentos.
snapshot() {
  compose exec -T db psql -U fluengo -d fluengo -q -v ON_ERROR_STOP=1 -c \
    "COPY ($2) TO STDOUT" </dev/null >"$1"
}

has_table() {
  found=$(compose exec -T db psql -U fluengo -d fluengo -qAt -v ON_ERROR_STOP=1 -c \
    "select to_regclass('public.$1') is not null" </dev/null) ||
    die 'não foi possível ler os controles de privacidade; nada foi alterado'
  [ "$found" = t ]
}

snapshot_table() {
  if has_table "$1"; then
    snapshot "$2" "$3" ||
      die 'não foi possível guardar os controles de privacidade; nada foi alterado'
  else
    : >"$2"
  fi
}

# Daqui em diante, qualquer saída religa a API enquanto o banco ainda é o atual.
# Depois da troca, a API só volta após reaplicar exclusões e revogações.
controls=
api_can_start=1
stopped=1
finish() {
  status=$?
  trap '' HUP INT TERM
  [ -z "$partial" ] || rm -f "$partial"
  [ -z "$controls" ] || rm -rf "$controls"
  if [ -n "$stopped" ]; then
    if [ "$api_can_start" = 1 ]; then
      if ! start_api; then
        echo 'Não consegui religar a API: rode "docker compose -f infra/compose.yml up -d".' >&2
        [ "$status" != 0 ] || status=1
      fi
    else
      echo 'A API ficou parada: a restauração não reaplicou as exclusões e revogações.' >&2
      [ "$status" != 0 ] || status=1
    fi
  fi
  exit "$status"
}
trap finish EXIT
# Queda do SSH: o terminal some, então o resto da saída vai para um arquivo.
trap 'exec >>"$backups/restauracao.log" 2>&1; exit 129' HUP
trap 'exit 130' INT TERM

compose stop api </dev/null
if make_dump antes-restauracao; then
  echo "Estado anterior guardado em $dump_file"
elif [ -n "$without_copy" ]; then
  echo 'Seguindo SEM cópia do banco atual, como você pediu.'
else
  die 'não foi possível copiar o banco atual, então nada foi alterado. Se ele estiver mesmo ilegível, veja --sem-copia em docs/VPS.md'
fi

# Guarda o que precisa continuar valendo depois da troca, enquanto o banco atual ainda responde.
controls=$(mktemp -d "$backups/.controles.XXXXXX") ||
  die 'não foi possível criar a pasta temporária dos controles de privacidade; nada foi alterado'
snapshot_table deleted_users "$controls/deleted" \
  'SELECT user_id, deleted_at FROM public.deleted_users'
snapshot_table devices "$controls/devices" \
  'SELECT id, statistics_consent, statistics_version, statistics_at, ads_consent, ads_version, ads_at FROM public.devices WHERE (NOT statistics_consent AND statistics_at IS NOT NULL) OR (NOT ads_consent AND ads_at IS NOT NULL)'
snapshot_table account_consents "$controls/account" \
  'SELECT user_id, marketing, marketing_version, marketing_at FROM public.account_consents WHERE NOT marketing AND marketing_at IS NOT NULL'
snapshot_table profiles "$controls/community" \
  'SELECT user_id FROM public.profiles WHERE NOT community'

# Carrega num banco à parte: se algo falhar, o banco atual continua como está.
compose exec -T db dropdb -U fluengo --if-exists --force fluengo_restaurando </dev/null
compose exec -T db createdb -U fluengo fluengo_restaurando </dev/null
compose exec -T db pg_restore -U fluengo -d fluengo_restaurando --no-owner --exit-on-error <"$file" ||
  die 'não foi possível carregar o backup; o banco atual não foi alterado'

compose exec -T db dropdb -U fluengo --if-exists --force fluengo_anterior </dev/null
compose exec -T db psql -U fluengo -d postgres -q -v ON_ERROR_STOP=1 -c \
  "select pg_terminate_backend(pid) from pg_stat_activity where datname = 'fluengo' and pid <> pg_backend_pid()" \
  </dev/null >/dev/null
api_can_start=
# Um único comando é uma única transação: ou os dois nomes mudam, ou nenhum.
compose exec -T db psql -U fluengo -d postgres -q -v ON_ERROR_STOP=1 -c \
  'ALTER DATABASE fluengo RENAME TO fluengo_anterior; ALTER DATABASE fluengo_restaurando RENAME TO fluengo;' \
  </dev/null
compose exec -T db dropdb -U fluengo --if-exists --force fluengo_anterior </dev/null

apply="$controls/aplicar.sql"
{
  cat <<'SQL'
CREATE TABLE IF NOT EXISTS deleted_users (
  user_id uuid PRIMARY KEY,
  deleted_at timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TEMP TABLE deleted_controls (user_id uuid, deleted_at timestamp with time zone);
COPY deleted_controls FROM STDIN;
SQL
  cat "$controls/deleted"
  printf '%s\n' '\.'
  cat <<'SQL'
INSERT INTO deleted_users (user_id, deleted_at)
SELECT user_id, deleted_at FROM deleted_controls
ON CONFLICT (user_id) DO UPDATE
SET deleted_at = GREATEST(deleted_users.deleted_at, EXCLUDED.deleted_at);
DELETE FROM users WHERE id IN (SELECT user_id FROM deleted_users);

CREATE TEMP TABLE device_controls (
  id uuid,
  statistics_consent boolean,
  statistics_version text,
  statistics_at timestamp with time zone,
  ads_consent boolean,
  ads_version text,
  ads_at timestamp with time zone
);
COPY device_controls FROM STDIN;
SQL
  cat "$controls/devices"
  printf '%s\n' '\.'
  cat <<'SQL'
CREATE TEMP TABLE account_controls (
  user_id uuid,
  marketing boolean,
  marketing_version text,
  marketing_at timestamp with time zone
);
COPY account_controls FROM STDIN;
SQL
  cat "$controls/account"
  printf '%s\n' '\.'
  cat <<'SQL'
CREATE TEMP TABLE community_controls (user_id uuid);
COPY community_controls FROM STDIN;
SQL
  cat "$controls/community"
  printf '%s\n' '\.'
  cat <<'SQL'
DO $do$
BEGIN
  IF to_regclass('public.devices') IS NOT NULL THEN
    UPDATE devices d
    SET statistics_consent = false,
        statistics_version = s.statistics_version,
        statistics_at = s.statistics_at
    FROM device_controls s
    WHERE d.id = s.id
      AND NOT s.statistics_consent
      AND s.statistics_at IS NOT NULL
      AND (d.statistics_at IS NULL OR s.statistics_at >= d.statistics_at);
    UPDATE devices d
    SET ads_consent = false,
        ads_version = s.ads_version,
        ads_at = s.ads_at
    FROM device_controls s
    WHERE d.id = s.id
      AND NOT s.ads_consent
      AND s.ads_at IS NOT NULL
      AND (d.ads_at IS NULL OR s.ads_at >= d.ads_at);
  END IF;
  IF to_regclass('public.account_consents') IS NOT NULL THEN
    UPDATE account_consents a
    SET marketing = false,
        marketing_version = s.marketing_version,
        marketing_at = s.marketing_at
    FROM account_controls s
    WHERE a.user_id = s.user_id
      AND NOT s.marketing
      AND s.marketing_at IS NOT NULL
      AND (a.marketing_at IS NULL OR s.marketing_at >= a.marketing_at);
  END IF;
  IF to_regclass('public.profiles') IS NOT NULL THEN
    UPDATE profiles p
    SET community = false
    FROM community_controls s
    WHERE p.user_id = s.user_id
      AND p.community;
  END IF;
END;
$do$;
SQL
} >"$apply"

if ! compose exec -T db psql -U fluengo -d fluengo -q -v ON_ERROR_STOP=1 -f - <"$apply"; then
  stopped=
  die 'o banco foi restaurado, mas não foi possível reaplicar exclusões e revogações; a API continua parada. Corrija e suba a API manualmente.'
fi
rm -rf "$controls"
controls=
api_can_start=1

if ! start_api; then
  stopped=
  die 'o banco foi restaurado, mas a API NÃO voltou. Veja: docker compose -f infra/compose.yml logs --tail 50 migrate api'
fi
stopped=
echo 'Restauração concluída.'
