#!/bin/sh
# Testa backup.sh e restore.sh com um `docker` de mentira: não precisa de Docker nem de banco.
# Uso: sh infra/test-scripts.sh
set -eu

infra=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

mkdir "$work/bin"
cat >"$work/bin/docker" <<'STUB'
#!/bin/sh
printf '%s\n' "$*" >>"$STUB_LOG"
# Simula um sinal (queda do SSH, por exemplo) chegando ao script durante um comando.
if [ -n "${SIGNAL_AT:-}" ]; then
  case "$*" in *"$SIGNAL_AT"*) kill -"$SIGNAL_NAME" "$PPID" ;; esac
fi
case "$*" in
  *'run '*' api node '*)
    printf '%s\n' "${BACKUP_ALERT_TO:-}" >>"$STUB_ALERTS"
    if [ -n "${FAIL_ALERT:-}" ]; then
      echo 'detalhes privados do SMTP' >&2
      exit 42
    fi
    ;;
  *'up -d'*' api') [ -z "${FAIL_API:-}" ] || exit 1 ;;
  *pg_dump*)
    printf 'PGDMP dados'
    [ -z "${FAIL_DUMP:-}" ] || exit 1
    ;;
  *'pg_restore -f /dev/null'*)
    [ -z "${FAIL_CHECK:-}" ] || exit 1
    grep -q PGDMP || exit 1
    ;;
  *pg_restore*)
    cat >/dev/null
    [ -z "${FAIL_LOAD:-}" ] || exit 1
    ;;
  *"to_regclass('public."*)
    printf 't\n'
    ;;
  *'COPY (SELECT user_id, deleted_at FROM public.deleted_users)'*)
    printf '11111111-1111-4111-8111-111111111111\t2026-12-30 10:00:00+00\n'
    ;;
  *'COPY (SELECT id, statistics_consent,'*)
    printf '22222222-2222-4222-8222-222222222222\tf\tv1\t2026-12-30 10:00:00+00\tt\tv1\t2026-12-30 10:00:00+00\n'
    ;;
  *'COPY (SELECT user_id, marketing,'*)
    printf '33333333-3333-4333-8333-333333333333\tf\tv1\t2026-12-30 10:00:00+00\n'
    ;;
  *'COPY (SELECT user_id FROM public.profiles'*)
    printf '44444444-4444-4444-8444-444444444444\n'
    ;;
  *' -f -')
    [ -z "${FAIL_PRIVACY:-}" ] || exit 1
    cat >>"$STUB_SQL_LOG"
    ;;
esac
STUB
# No MinGit não existe chmod, e lá o shebang já basta.
! command -v chmod >/dev/null || chmod +x "$work/bin/docker"
PATH="$work/bin:$PATH"
export PATH STUB_LOG="$work/log" STUB_ALERTS="$work/alerts" STUB_SQL_LOG="$work/sql"

failures=0
check() {
  name=$1
  shift
  if "$@"; then
    echo "ok   $name"
  else
    echo "FALHOU $name"
    failures=$((failures + 1))
  fi
}
reset() {
  rm -rf "$work/backups"
  mkdir "$work/backups"
  : >"$STUB_LOG"
  : >"$STUB_ALERTS"
  export BACKUP_ALERT_TO=alerta@example.invalid
  : >"$STUB_SQL_LOG"
  export BACKUP_DIR="$work/backups" BACKUP_RETENTION_DAYS=7
}
one_alert() { [ "$(cat "$STUB_ALERTS")" = 'alerta@example.invalid' ]; }
count() { find "$work/backups" -type f -name "$1" | wc -l | tr -d ' '; }
temp_dirs() { find "$work/backups" -name '.controles.*' | wc -l | tr -d ' '; }
fails() { ! "$@" >/dev/null 2>&1; }
logged() { grep -q -- "$1" "$STUB_LOG"; }
not_logged() { ! logged "$1"; }
backup() { sh "$infra/backup.sh" </dev/null; }
# $1 = o que a pessoa digita; o resto vai para o restore.sh.
restore() {
  answer=$1
  shift
  printf '%s\n' "$answer" | sh "$infra/restore.sh" "$@"
}

reset
check 'backup termina com sucesso' backup
check 'backup grava um arquivo com data' [ "$(count 'fluengo-????????-??????.dump')" = 1 ]
check 'backup não deixa parcial' [ "$(count '.parcial*')" = 0 ]
check 'backup bem-sucedido não envia alerta' [ ! -s "$STUB_ALERTS" ]

reset
export FAIL_DUMP=1
check 'falha no pg_dump dá código de erro' fails backup
unset FAIL_DUMP
check 'falha no pg_dump não deixa arquivo' [ "$(count '*')" = 0 ]
check 'falha no pg_dump avisa o dono uma vez' one_alert
check 'alerta dispensa o banco e a API em execução' logged 'run --rm --no-deps -T -e BACKUP_ALERT_TO api node'
check 'destinatário não aparece nos argumentos' not_logged 'alerta@example.invalid'

reset
export FAIL_CHECK=1
check 'arquivo ilegível dá código de erro' fails backup
unset FAIL_CHECK
check 'arquivo ilegível não fica com nome válido' [ "$(count '*')" = 0 ]
check 'falha na conferência envia alerta' one_alert

reset
touch -d '30 days ago' "$work/backups/fluengo-20000101-000000.dump"
touch -d '30 days ago' "$work/backups/antes-restauracao-20000101-000000.dump"
touch -d '7 days ago' "$work/backups/fluengo-20000103-000000.dump"
touch -d '6 days ago' "$work/backups/fluengo-20000102-000000.dump"
touch -d '6 days ago' "$work/backups/antes-restauracao-20000102-000000.dump"
backup >/dev/null
check 'retenção apaga o antigo' [ ! -e "$work/backups/fluengo-20000101-000000.dump" ]
check 'retenção apaga ao completar o prazo' [ ! -e "$work/backups/fluengo-20000103-000000.dump" ]
check 'retenção guarda o recente' [ -e "$work/backups/fluengo-20000102-000000.dump" ]
check 'retenção apaga cópia de segurança antiga' [ ! -e "$work/backups/antes-restauracao-20000101-000000.dump" ]
check 'retenção guarda cópia de segurança recente' [ -e "$work/backups/antes-restauracao-20000102-000000.dump" ]

reset
export BACKUP_RETENTION_DAYS=muitos
check 'retenção inválida dá erro' fails backup
check 'retenção inválida envia alerta' one_alert

reset
export BACKUP_DIR="$work/log"
check 'destino que não é pasta dá erro' fails backup
check 'falha ao preparar a pasta envia alerta' one_alert

reset
export FAIL_DUMP=1 FAIL_ALERT=1
status=0
output=$(backup 2>&1) || status=$?
unset FAIL_DUMP FAIL_ALERT
check 'falha no alerta preserva o erro do backup' [ "$status" = 1 ]
check 'falha no alerta não repete o envio' one_alert
check 'falha no alerta gera aviso local' grep -q 'não foi possível enviar o alerta' <<EOF
$output
EOF
check 'erro do SMTP fica fora do log' fails grep -q 'detalhes privados' <<EOF
$output
EOF

reset
export BACKUP_ALERT_TO=' ' FAIL_DUMP=1
check 'sem destinatário o backup continua falhando' fails backup
unset FAIL_DUMP
check 'destinatário em branco desliga o alerta' [ ! -s "$STUB_ALERTS" ]

reset
export BACKUP_RETENTION_DAYS=0
check 'retenção zero dá erro' fails backup

reset
printf 'PGDMP dados' >"$work/good.dump"
printf 'lixo' >"$work/bad.dump"
check 'restauração sem confirmação falha' fails restore nao "$work/good.dump"
check 'sem confirmação, a API não para' not_logged 'stop api'
: >"$STUB_LOG"
check 'arquivo inválido é recusado' fails restore RESTAURAR "$work/bad.dump"
check 'arquivo inválido não para a API' not_logged 'stop api'
check 'arquivo inexistente é recusado' fails restore RESTAURAR "$work/nao-existe.dump"

reset
check 'restauração confirmada funciona' restore RESTAURAR "$work/good.dump"
check 'guarda o estado anterior' [ "$(count 'antes-restauracao-*.dump')" = 1 ]
check 'troca o banco' logged 'RENAME TO fluengo;'
check 'reaplica exclusões' grep -q 'DELETE FROM users WHERE id IN (SELECT user_id FROM deleted_users)' "$STUB_SQL_LOG"
check 'reaplica revogações de aparelho' grep -q 'UPDATE devices d' "$STUB_SQL_LOG"
check 'reaplica revogações de conta' grep -q 'UPDATE account_consents a' "$STUB_SQL_LOG"
check 'reaplica saída da comunidade' grep -q 'UPDATE profiles p' "$STUB_SQL_LOG"
check 'religa a API' logged 'up -d .*api'
check 'não deixa controles temporários' [ "$(temp_dirs)" = 0 ]

reset
export FAIL_PRIVACY=1
check 'falha ao reaplicar controles dá erro' fails restore RESTAURAR "$work/good.dump"
unset FAIL_PRIVACY
check 'falha nos controles não religa a API' not_logged 'up -d --wait --wait-timeout 120 api'
check 'falha nos controles não deixa temporários' [ "$(temp_dirs)" = 0 ]

reset
export FAIL_LOAD=1
check 'falha ao carregar dá erro' fails restore RESTAURAR "$work/good.dump"
unset FAIL_LOAD
check 'falha ao carregar não troca o banco' not_logged 'RENAME'
check 'falha ao carregar religa a API' logged 'up -d .*api'

reset
check '--sim dispensa a pergunta' restore '' --sim "$work/good.dump"

# A sequência inteira de comandos: nada a mais, nada a menos, nesta ordem.
commands() { sed 's/^compose -f [^ ]* //' "$STUB_LOG"; }
reset
restore RESTAURAR "$work/good.dump" >/dev/null
cat >"$work/expected" <<'EXPECTED'
up -d --wait db
exec -T db pg_restore -f /dev/null
stop api
exec -T db pg_dump -U fluengo -d fluengo -Fc
exec -T db pg_restore -f /dev/null
exec -T db psql -U fluengo -d fluengo -qAt -v ON_ERROR_STOP=1 -c select to_regclass('public.deleted_users') is not null
exec -T db psql -U fluengo -d fluengo -q -v ON_ERROR_STOP=1 -c COPY (SELECT user_id, deleted_at FROM public.deleted_users) TO STDOUT
exec -T db psql -U fluengo -d fluengo -qAt -v ON_ERROR_STOP=1 -c select to_regclass('public.devices') is not null
exec -T db psql -U fluengo -d fluengo -q -v ON_ERROR_STOP=1 -c COPY (SELECT id, statistics_consent, statistics_version, statistics_at, ads_consent, ads_version, ads_at FROM public.devices WHERE (NOT statistics_consent AND statistics_at IS NOT NULL) OR (NOT ads_consent AND ads_at IS NOT NULL)) TO STDOUT
exec -T db psql -U fluengo -d fluengo -qAt -v ON_ERROR_STOP=1 -c select to_regclass('public.account_consents') is not null
exec -T db psql -U fluengo -d fluengo -q -v ON_ERROR_STOP=1 -c COPY (SELECT user_id, marketing, marketing_version, marketing_at FROM public.account_consents WHERE NOT marketing AND marketing_at IS NOT NULL) TO STDOUT
exec -T db psql -U fluengo -d fluengo -qAt -v ON_ERROR_STOP=1 -c select to_regclass('public.profiles') is not null
exec -T db psql -U fluengo -d fluengo -q -v ON_ERROR_STOP=1 -c COPY (SELECT user_id FROM public.profiles WHERE NOT community) TO STDOUT
exec -T db dropdb -U fluengo --if-exists --force fluengo_restaurando
exec -T db createdb -U fluengo fluengo_restaurando
exec -T db pg_restore -U fluengo -d fluengo_restaurando --no-owner --exit-on-error
exec -T db dropdb -U fluengo --if-exists --force fluengo_anterior
exec -T db psql -U fluengo -d postgres -q -v ON_ERROR_STOP=1 -c select pg_terminate_backend(pid) from pg_stat_activity where datname = 'fluengo' and pid <> pg_backend_pid()
exec -T db psql -U fluengo -d postgres -q -v ON_ERROR_STOP=1 -c ALTER DATABASE fluengo RENAME TO fluengo_anterior; ALTER DATABASE fluengo_restaurando RENAME TO fluengo;
exec -T db dropdb -U fluengo --if-exists --force fluengo_anterior
exec -T db psql -U fluengo -d fluengo -q -v ON_ERROR_STOP=1 -f -
up -d --wait --wait-timeout 120 api
EXPECTED
commands >"$work/actual"
check 'restauração executa os passos na ordem' diff "$work/expected" "$work/actual"

reset
export FAIL_API=1
check 'API que não volta dá código de erro' fails restore RESTAURAR "$work/good.dump"
output=$(restore RESTAURAR "$work/good.dump" 2>&1) || true
unset FAIL_API
said() { case $output in *"$1"*) ;; *) return 1 ;; esac; }
silent() { ! said "$1"; }
check 'API que não volta não anuncia conclusão' silent 'Restauração concluída'

for signal in HUP INT TERM; do
  reset
  export SIGNAL_NAME=$signal SIGNAL_AT=createdb
  check "$signal na restauração dá código de erro" fails restore RESTAURAR "$work/good.dump"
  check "$signal na restauração religa a API" logged 'up -d .*api'
  check "$signal na restauração não troca o banco" not_logged 'RENAME'
  reset
  export SIGNAL_AT=pg_dump
  check "$signal no backup dá código de erro" fails backup
  check "$signal no backup não deixa parcial" [ "$(count '.parcial*')" = 0 ]
  check "$signal no backup envia um alerta" one_alert
  unset SIGNAL_NAME SIGNAL_AT
done

reset
export FAIL_DUMP=1
check 'banco ilegível: o padrão é parar' fails restore RESTAURAR "$work/good.dump"
check 'banco ilegível: o padrão não troca o banco' not_logged 'RENAME'
check 'falha na restauração não dispara alerta diário' [ ! -s "$STUB_ALERTS" ]
: >"$STUB_LOG"
check '--sem-copia exige confirmação própria' fails restore RESTAURAR --sim --sem-copia "$work/good.dump"
check 'sem a confirmação própria, a API não para' not_logged 'stop api'
: >"$STUB_LOG"
check '--sem-copia confirmado restaura' restore 'SEM COPIA' --sim --sem-copia "$work/good.dump"
check '--sem-copia troca o banco' logged 'RENAME TO fluengo;'
check '--sem-copia não deixa arquivo pela metade' [ "$(count '*.dump')$(count '.parcial*')" = 00 ]
unset FAIL_DUMP

[ "$failures" = 0 ] || {
  echo "$failures falha(s)"
  exit 1
}
echo 'Todos os testes dos scripts passaram.'
