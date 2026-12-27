#!/bin/sh
# Faz uma cópia do banco. Uso: sh infra/backup.sh
# Destino: infra/backups (ou BACKUP_DIR). Guarda BACKUP_RETENTION_DAYS dias (padrão 14).
set -eu

infra=$(cd "$(dirname "$0")" && pwd)
. "$infra/lib.sh"

days=$(setting BACKUP_RETENTION_DAYS 14)
case $days in
  '' | *[!0-9]*) die "BACKUP_RETENTION_DAYS deve ser um número de dias, não \"$days\"" ;;
esac

trap '[ -z "$partial" ] || rm -f "$partial"' EXIT
trap 'exit 130' HUP INT TERM

make_dump fluengo || die 'o backup não foi feito'
echo "Backup gravado em $dump_file"

# Só depois de um backup bom. As cópias "antes-restauracao-*" não são apagadas.
find "$backups" -maxdepth 1 -type f -name 'fluengo-*.dump' -mtime +"$days" -exec rm -f {} +
