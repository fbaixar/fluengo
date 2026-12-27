#!/bin/sh
# Troca o banco atual pelo conteúdo de um backup.
# Uso: sh infra/restore.sh [--sim] caminho/do/arquivo.dump
# Sem --sim, pede que você digite RESTAURAR.
set -eu

infra=$(cd "$(dirname "$0")" && pwd)

confirmed=
if [ "${1:-}" = --sim ]; then
  confirmed=1
  shift
fi
[ $# = 1 ] || {
  echo 'Uso: sh infra/restore.sh [--sim] arquivo.dump' >&2
  exit 2
}
file=$1

. "$infra/lib.sh"
[ -f "$file" ] && [ -s "$file" ] || die "arquivo não encontrado ou vazio: $file"

compose up -d --wait db </dev/null
check_dump "$file" || die 'o arquivo não é um backup válido; nada foi alterado'

if [ -z "$confirmed" ]; then
  echo "Os dados atuais serão trocados pelos de: $file"
  printf 'Digite RESTAURAR para continuar: '
  read -r answer || answer=
  [ "$answer" = RESTAURAR ] || die 'restauração cancelada; nada foi alterado'
fi

# Daqui em diante, qualquer saída religa a API.
finish() {
  [ -z "$partial" ] || rm -f "$partial"
  compose up -d api </dev/null || echo 'Não consegui religar a API: rode "docker compose -f infra/compose.yml up -d".' >&2
}
trap finish EXIT
trap 'exit 130' INT TERM

compose stop api </dev/null
make_dump antes-restauracao
echo "Estado anterior guardado em $dump_file"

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

echo 'Restauração concluída.'
