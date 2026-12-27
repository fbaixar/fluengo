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
esac
STUB
# No MinGit não existe chmod, e lá o shebang já basta.
! command -v chmod >/dev/null || chmod +x "$work/bin/docker"
PATH="$work/bin:$PATH"
export PATH STUB_LOG="$work/log"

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
  export BACKUP_DIR="$work/backups" BACKUP_RETENTION_DAYS=7
}
count() { find "$work/backups" -type f -name "$1" | wc -l | tr -d ' '; }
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

reset
export FAIL_DUMP=1
check 'falha no pg_dump dá código de erro' fails backup
unset FAIL_DUMP
check 'falha no pg_dump não deixa arquivo' [ "$(count '*')" = 0 ]

reset
export FAIL_CHECK=1
check 'arquivo ilegível dá código de erro' fails backup
unset FAIL_CHECK
check 'arquivo ilegível não fica com nome válido' [ "$(count '*')" = 0 ]

reset
touch -d '30 days ago' "$work/backups/fluengo-20000101-000000.dump"
touch -d '30 days ago' "$work/backups/antes-restauracao-20000101-000000.dump"
touch -d '2 days ago' "$work/backups/fluengo-20000102-000000.dump"
backup >/dev/null
check 'retenção apaga o antigo' [ ! -e "$work/backups/fluengo-20000101-000000.dump" ]
check 'retenção guarda o recente' [ -e "$work/backups/fluengo-20000102-000000.dump" ]
check 'retenção não apaga cópia de segurança' [ -e "$work/backups/antes-restauracao-20000101-000000.dump" ]

reset
export BACKUP_RETENTION_DAYS=muitos
check 'retenção inválida dá erro' fails backup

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
check 'religa a API' logged 'up -d .*api'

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
exec -T db dropdb -U fluengo --if-exists --force fluengo_restaurando
exec -T db createdb -U fluengo fluengo_restaurando
exec -T db pg_restore -U fluengo -d fluengo_restaurando --no-owner --exit-on-error
exec -T db dropdb -U fluengo --if-exists --force fluengo_anterior
exec -T db psql -U fluengo -d postgres -q -v ON_ERROR_STOP=1 -c select pg_terminate_backend(pid) from pg_stat_activity where datname = 'fluengo' and pid <> pg_backend_pid()
exec -T db psql -U fluengo -d postgres -q -v ON_ERROR_STOP=1 -c ALTER DATABASE fluengo RENAME TO fluengo_anterior; ALTER DATABASE fluengo_restaurando RENAME TO fluengo;
exec -T db dropdb -U fluengo --if-exists --force fluengo_anterior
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
  unset SIGNAL_NAME SIGNAL_AT
done

reset
export FAIL_DUMP=1
check 'banco ilegível: o padrão é parar' fails restore RESTAURAR "$work/good.dump"
check 'banco ilegível: o padrão não troca o banco' not_logged 'RENAME'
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
