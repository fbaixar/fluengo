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

# Daqui em diante, qualquer saída religa a API.
stopped=1
finish() {
  status=$?
  trap '' HUP INT TERM
  [ -z "$partial" ] || rm -f "$partial"
  if [ -n "$stopped" ] && ! start_api; then
    echo 'Não consegui religar a API: rode "docker compose -f infra/compose.yml up -d".' >&2
    [ "$status" != 0 ] || status=1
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

# Carrega num banco à parte: se algo falhar, o banco atual continua como está.
compose exec -T db dropdb -U fluengo --if-exists --force fluengo_restaurando </dev/null
compose exec -T db createdb -U fluengo fluengo_restaurando </dev/null
compose exec -T db pg_restore -U fluengo -d fluengo_restaurando --no-owner --exit-on-error <"$file" ||
  die 'não foi possível carregar o backup; o banco atual não foi alterado'

compose exec -T db dropdb -U fluengo --if-exists --force fluengo_anterior </dev/null
compose exec -T db psql -U fluengo -d postgres -q -v ON_ERROR_STOP=1 -c \
  "select pg_terminate_backend(pid) from pg_stat_activity where datname = 'fluengo' and pid <> pg_backend_pid()" \
  </dev/null >/dev/null
# Um único comando é uma única transação: ou os dois nomes mudam, ou nenhum.
compose exec -T db psql -U fluengo -d postgres -q -v ON_ERROR_STOP=1 -c \
  'ALTER DATABASE fluengo RENAME TO fluengo_anterior; ALTER DATABASE fluengo_restaurando RENAME TO fluengo;' \
  </dev/null
compose exec -T db dropdb -U fluengo --if-exists --force fluengo_anterior </dev/null

if ! start_api; then
  stopped=
  die 'o banco foi restaurado, mas a API NÃO voltou. Veja: docker compose -f infra/compose.yml logs --tail 50 migrate api'
fi
stopped=
echo 'Restauração concluída.'
