# Partes comuns de backup.sh e restore.sh. Não execute direto.
# Espera `infra` (a pasta deste arquivo) já definida.

compose() { docker compose -f "$infra/compose.yml" "$@"; }

die() {
  echo "Erro: $*" >&2
  exit 1
}

# Valor da variável de ambiente; se vazia, o do infra/.env; se não houver, o padrão.
setting() {
  eval "value=\${$1:-}"
  if [ -z "$value" ] && [ -f "$infra/.env" ]; then
    value=$(sed -n "s/^$1=//p" "$infra/.env" | tail -n 1 | tr -d "\r\"'")
  fi
  printf '%s' "${value:-$2}"
}

# Lê o arquivo inteiro: um dump cortado pela metade também é recusado.
check_dump() { compose exec -T db pg_restore -f /dev/null <"$1"; }

# Grava um dump em $backups com o prefixo $1 e deixa o caminho em $dump_file.
# Só ganha o nome definitivo depois de conferido. Se falhar, devolve 1 sem deixar arquivo.
# (Cada passo é conferido aqui porque quem chama com `||` desliga o `set -e`.)
partial=
make_dump() {
  partial=$(mktemp "$backups/.parcial.XXXXXX") || return 1
  if ! compose exec -T db pg_dump -U fluengo -d fluengo -Fc </dev/null >"$partial"; then
    discard_partial 'o pg_dump falhou'
    return 1
  fi
  if ! { [ -s "$partial" ] && check_dump "$partial"; }; then
    discard_partial 'o backup gerado não pôde ser lido'
    return 1
  fi
  dump_file="$backups/$1-$(date +%Y%m%d-%H%M%S).dump"
  [ ! -e "$dump_file" ] || dump_file="${dump_file%.dump}-$$.dump"
  mv "$partial" "$dump_file" || return 1
  partial=
}
discard_partial() {
  echo "Erro: $1; nenhum arquivo foi criado" >&2
  rm -f "$partial"
  partial=
}

backups=$(setting BACKUP_DIR "$infra/backups")
umask 077
mkdir -p "$backups"
