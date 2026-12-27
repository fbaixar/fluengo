#!/bin/sh
# Prova o Compose de ponta a ponta com valores falsos. É o que o CI roda.
# APAGA os volumes no final: nunca rode numa instalação de verdade.
set -eu

infra=$(cd "$(dirname "$0")" && pwd)
. "$infra/lib.sh"
[ ! -e "$infra/.env" ] || die 'infra/.env já existe; este teste só roda numa cópia limpa'

step() { printf '\n== %s ==\n' "$1"; }
work=$(mktemp -d)
cleanup() {
  status=$?
  [ "$status" = 0 ] || compose logs --no-color --tail 80 || true
  compose down -v --remove-orphans || true
  rm -rf "$work" "$infra/.env" "$infra/backups"
}
trap cleanup EXIT

step 'sem uma variável obrigatória, não sobe'
printf 'DOMAIN=localhost\nSMTP_HOST=smtp.invalid\nMAIL_FROM=a@example.invalid\n' >"$infra/.env"
if compose config -q 2>"$work/error"; then die 'aceitou sem POSTGRES_PASSWORD'; fi
cat "$work/error"
grep -q 'preencha POSTGRES_PASSWORD' "$work/error"

cat >"$infra/.env" <<'ENV'
DOMAIN=localhost
SITE_ADDRESS=:80
POSTGRES_PASSWORD='falsa @:/?#$ so do teste'
SMTP_HOST=smtp.invalid
MAIL_FROM='Fluengo <teste@example.invalid>'
BACKUP_RETENTION_DAYS=7
ENV

step 'subir tudo com um comando'
compose up -d --build
wait_ready() {
  for _ in $(seq 60); do
    curl -fsS http://localhost/api/ready && echo && return 0
    sleep 2
  done
  die '/api/ready não respondeu'
}
wait_ready

step 'site pelo Caddy: cabeçalhos, cache e compressão'
curl -fsS -D "$work/headers" http://localhost/ >"$work/index.html"
grep -q '<div id="root">' "$work/index.html"
cat "$work/headers"
grep -qi "^content-security-policy: default-src 'self'" "$work/headers"
grep -qi '^x-content-type-options: nosniff' "$work/headers"
grep -qi '^cache-control: no-cache' "$work/headers"
asset=$(grep -o '/assets/[^"]*\.js' "$work/index.html" | head -n 1)
curl -fsS -H 'Accept-Encoding: gzip' -D "$work/headers" -o /dev/null "http://localhost$asset"
grep -qi '^cache-control: .*immutable' "$work/headers"
grep -qi '^content-encoding: gzip' "$work/headers"
[ "$(curl -s -o /dev/null -w '%{http_code}' http://localhost/assets/nao-existe.js)" = 404 ]
curl -fsS http://localhost/uma/rota/do/site | grep -q '<div id="root">'
# Um domínio de verdade liga o HTTPS (porta 443) com a mesma configuração.
# (`docker run`, porque `compose run` disputaria o IP fixo com o Caddy que está no ar.)
docker run --rm --network none -e SITE_ADDRESS=fluengo.example --entrypoint caddy fluengo-web \
  adapt --config /etc/caddy/Caddyfile >"$work/caddy.json"
grep -q '":443"' "$work/caddy.json"

step 'API pelo Caddy'
curl -fsS -D "$work/headers" http://localhost/api/courses >"$work/courses.json"
grep -q '"courses":\[{' "$work/courses.json"
etag=$(sed -n 's/^[Ee][Tt]ag: //p' "$work/headers" | tr -d '\r')
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "If-None-Match: $etag" http://localhost/api/courses)" = 304 ]
login() {
  curl -s -o /dev/null -w '%{http_code}' -H "Origin: $1" -H 'Content-Type: application/json' \
    -d '{"email":"ninguem@example.invalid","password":"senha-falsa-123","client":"web"}' \
    http://localhost/api/session
}
[ "$(login https://localhost)" = 401 ]
[ "$(login https://intruso.example)" = 403 ]

step 'API e banco sem porta pública, processos sem root'
for service in db api; do
  bindings=$(docker inspect -f '{{json .HostConfig.PortBindings}}' "$(compose ps -q $service)")
  echo "$service: portas publicadas = $bindings"
  [ "$bindings" = '{}' ] || [ "$bindings" = null ]
done
! curl -s --max-time 3 http://127.0.0.1:3000/health
! nc -z -w 3 127.0.0.1 5432
for service in api caddy; do
  uid=$(compose exec -T $service id -u </dev/null)
  echo "$service: uid $uid"
  [ "$uid" != 0 ]
done
[ "$(docker inspect -f '{{.State.Health.Status}}' "$(compose ps -q api)")" = healthy ]

step 'X-Forwarded-For forjado não vale'
client=$(docker run --rm --network fluengo_web --entrypoint node fluengo-api --input-type=module -e "
  import { networkInterfaces } from 'node:os';
  const headers = { 'x-forwarded-for': '203.0.113.9' };
  await fetch('http://caddy/api/prova-pelo-caddy', { headers });
  await fetch('http://api:3000/prova-direta', { headers });
  console.log(networkInterfaces().eth0[0].address);
")
sleep 1
compose logs --no-color api >"$work/api.log"
for path in prova-pelo-caddy prova-direta; do
  line=$(grep "$path" "$work/api.log" | grep remoteAddress)
  echo "$line"
  echo "$line" | grep -qF "\"remoteAddress\":\"$client\""
done
! grep -qF 203.0.113.9 "$work/api.log"

sql() {
  compose exec -T db psql -U fluengo -d fluengo -v ON_ERROR_STOP=1 -qtAc "$1" </dev/null
}

step 'backup, alteração, restauração'
sql "create table prova (valor text); insert into prova values ('original')"
sh "$infra/backup.sh"
dump=$(find "$infra/backups" -name 'fluengo-*.dump')
ls -l "$dump"
sql "update prova set valor = 'alterado'; create table criada_depois (id int)"
echo "antes de restaurar: $(sql 'select valor from prova')"
sh "$infra/restore.sh" --sim "$dump"
value=$(sql 'select valor from prova')
echo "depois de restaurar: $value"
[ "$value" = original ]
[ -z "$(sql "select to_regclass('criada_depois')")" ]
ls -l "$infra/backups"
wait_ready

step 'um arquivo inválido é recusado sem mexer no banco'
echo lixo >"$work/bad.dump"
if sh "$infra/restore.sh" --sim "$work/bad.dump"; then die 'aceitou um arquivo inválido'; fi
[ "$(sql 'select valor from prova')" = original ]

step 'encerramento limpo com SIGTERM'
api=$(compose ps -q api)
compose stop api
code=$(docker inspect -f '{{.State.ExitCode}}' "$api")
echo "api saiu com código $code"
[ "$code" = 0 ]

step 'tudo certo'
