#!/bin/sh
# Faz uma cópia do banco. Uso: sh infra/backup.sh
# Destino: infra/backups (ou BACKUP_DIR). Guarda BACKUP_RETENTION_DAYS dias (padrão 14).
# Se falhar e BACKUP_ALERT_TO estiver preenchido, avisa o dono por e-mail pelo mesmo SMTP da API.
set -eu

infra=$(cd "$(dirname "$0")" && pwd)
partial=
alerted=

send_alert() {
  [ -z "$alerted" ] || return 0
  alerted=1
  to=$(setting BACKUP_ALERT_TO '')
  to=$(printf '%s' "$to" | sed 's/^[[:space:]]*//; s/[[:space:]]*$//')
  [ -n "$to" ] || return 0
  export BACKUP_ALERT_TO="$to"
  if ! compose run --rm --no-deps -T -e BACKUP_ALERT_TO api \
    node apps/api/src/backup-alert-cli.ts </dev/null >/dev/null 2>&1; then
    echo 'Erro: não foi possível enviar o alerta de falha do backup.' >&2
    return 1
  fi
}

finish() {
  status=$?
  set +e
  trap - EXIT HUP INT TERM
  [ -z "$partial" ] || rm -f "$partial"
  if [ "$status" != 0 ]; then
    send_alert || true
  fi
  exit "$status"
}

trap finish EXIT
trap 'exit 130' HUP INT TERM

. "$infra/lib.sh"

days=$(setting BACKUP_RETENTION_DAYS 14)
case $days in
  '' | *[!0-9]*) die "BACKUP_RETENTION_DAYS deve ser um número de dias, não \"$days\"" ;;
esac
[ "$days" -ge 1 ] || die 'BACKUP_RETENTION_DAYS deve ser pelo menos 1'

make_dump fluengo || die 'o backup não foi feito'
echo "Backup gravado em $dump_file"

# Só depois de um backup bom. As cópias "antes-restauracao-*" seguem o mesmo prazo.
# `find -mtime +N` exige mais de N dias completos: com N = dias - 1, descarta ao completar o prazo.
find "$backups" -maxdepth 1 -type f \
  \( -name 'fluengo-*.dump' -o -name 'antes-restauracao-*.dump' \) \
  -mtime +"$((days - 1))" -exec rm -f {} +
