#!/bin/sh
# Só no CI: sobe a API de desenvolvimento, com banco e e-mails numa pasta temporária, e espera.
set -eu
data="$RUNNER_TEMP/api-data"
mkdir -p "$data/emails"
DATA_DIR="$data" PORT=3000 nohup node apps/api/src/server.ts >"$RUNNER_TEMP/api.log" 2>&1 &

for _ in $(seq 1 60); do
  if curl -fsS 'http://127.0.0.1:3000/courses?from=pt-BR' >/dev/null 2>&1; then exit 0; fi
  sleep 1
done
cat "$RUNNER_TEMP/api.log"
exit 1
