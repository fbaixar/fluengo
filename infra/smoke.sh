#!/bin/sh
# Prova o Compose de ponta a ponta com valores falsos. É o que o CI roda.
# APAGA os volumes do próprio teste no final. Não é para a VPS: só roda com a variável abaixo.
# Uso no CI: FLUENGO_SMOKE_DESTRUTIVO=sim sh infra/smoke.sh
set -eu

infra=$(cd "$(dirname "$0")" && pwd)
[ "${FLUENGO_SMOKE_DESTRUTIVO:-}" = sim ] ||
  { echo 'Erro: este é o teste do CI, que apaga dados de teste. Não rode numa VPS.' >&2; exit 1; }

# Projeto, rede, portas e pasta de backup próprios: nada se mistura com uma instalação.
project=fluengo-smoke
export COMPOSE_PROJECT_NAME=$project
work=$(mktemp -d)
export BACKUP_DIR="$work/backups"
. "$infra/lib.sh"
site=http://localhost:18080

[ ! -e "$infra/.env" ] || die 'infra/.env já existe; este teste só roda numa cópia limpa'
label="label=com.docker.compose.project=$project"
containers=$(docker ps -aq --filter "$label")
volumes=$(docker volume ls -q --filter "$label")
networks=$(docker network ls -q --filter "$label")
[ -z "$containers$volumes$networks" ] ||
  die "já existem contêineres, volumes ou redes do projeto $project; nada foi alterado"

step() { printf '\n== %s ==\n' "$1"; }
cleanup() {
  status=$?
  if [ "$status" != 0 ]; then
    echo '--- quem está usando as portas ---'
    sudo -n ss -ltnup 2>/dev/null || ss -ltnup || true
    compose logs --no-color --tail 80 || true
  fi
  compose down -v --remove-orphans || true
  rm -rf "$work" "$infra/.env"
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
HTTP_PORT=18080
HTTPS_PORT=18443
WEB_SUBNET_PREFIX=172.30.99
WWW_ADDRESS=http://www.teste.invalid
ENV

step 'subir tudo com um comando'
compose up -d --build
wait_ready() {
  for _ in $(seq 60); do
    curl -fsS $site/api/ready && echo && return 0
    sleep 2
  done
  die '/api/ready não respondeu'
}
wait_ready

step 'site pelo Caddy: cabeçalhos, cache e compressão'
curl -fsS -D "$work/headers" "$site/idiomas" >"$work/index.html"
grep -q '<div id="root">' "$work/index.html"
# A página inicial e as de apresentação saem prontas; o APK que não existe é 404.
curl -fsS "$site/" | grep -q '<h1>'
curl -fsS "$site/es/como-funciona" | grep -q '<h1>'
curl -fsS "$site/robots.txt" | grep -q '^Sitemap:'
[ "$(curl -s -o /dev/null -w '%{http_code}' "$site/es/")" = 301 ]
[ "$(curl -s -o /dev/null -w '%{http_code}' "$site/como-funciona/")" = 301 ]
[ "$(curl -s -o /dev/null -w '%{http_code}' "$site/baixar/nao-existe.apk")" = 404 ]
cat "$work/headers"
grep -qi "^content-security-policy: default-src 'self'" "$work/headers"
grep -qi '^x-content-type-options: nosniff' "$work/headers"
grep -qi '^cache-control: no-cache' "$work/headers"
asset=$(grep -o '/assets/[^"]*\.js' "$work/index.html" | head -n 1)
curl -fsS -H 'Accept-Encoding: gzip' -D "$work/headers" -o /dev/null "$site$asset"
grep -qi '^cache-control: .*immutable' "$work/headers"
grep -qi '^content-encoding: gzip' "$work/headers"
[ "$(curl -s -o /dev/null -w '%{http_code}' "$site/assets/nao-existe.js")" = 404 ]
curl -fsS "$site/uma/rota/do/site" | grep -q '<div id="root">'
redirect=$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' -H 'Host: www.teste.invalid' "$site/pagina")
echo "www: $redirect"
[ "$redirect" = '301 https://localhost/pagina' ]
# Um domínio de verdade liga o HTTPS (porta 443) com a mesma configuração.
# (`docker run`, porque `compose run` disputaria o IP fixo com o Caddy que está no ar.)
docker run --rm --network none -e SITE_ADDRESS=fluengo.example --entrypoint caddy "$project-web" \
  adapt --config /etc/caddy/Caddyfile >"$work/caddy.json"
grep -q '":443"' "$work/caddy.json"

step 'API pelo Caddy'
curl -fsS -D "$work/headers" "$site/api/courses" >"$work/courses.json"
grep -q '"courses":\[{' "$work/courses.json"
etag=$(sed -n 's/^[Ee][Tt]ag: //p' "$work/headers" | tr -d '\r')
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "If-None-Match: $etag" "$site/api/courses")" = 304 ]
login() {
  curl -s -o /dev/null -w '%{http_code}' -H "Origin: $1" -H 'Content-Type: application/json' \
    -d '{"email":"ninguem@example.invalid","password":"senha-falsa-123","client":"web"}' \
    "$site/api/session"
}
[ "$(login https://localhost)" = 401 ]
[ "$(login https://intruso.example)" = 403 ]

# O app Android chama sem o /api; o navegador, no mesmo endereco, continua recebendo o site.
curl -fsS -A okhttp/5.0.0 "$site/courses?from=pt-BR" | grep -q '"courses":\[{'
curl -fsS -A okhttp/5.0.0 "$site/health" | grep -q '"status"'
curl -fsS "$site/courses" | grep -q '<div id="root">'
# POST tambem chega a API (senha errada: 401), e o app nao manda Origin.
[ "$(curl -s -o /dev/null -w '%{http_code}' -A okhttp/5.0.0 -H 'Content-Type: application/json' \
  -d '{"email":"ninguem@example.invalid","password":"senha-falsa-123","client":"android"}' "$site/session")" = 401 ]
[ "$(curl -s -o /dev/null -w '%{http_code}' -A okhttp/5.0.0 "$site/audio/pt-BR/nao-existe.mp3")" = 404 ]

step 'API e banco sem porta pública, processos sem root'
# Cada verificação devolve erro quando acha o problema. (`! comando` não serve: o set -e o ignora.)
no_bindings() {
  bindings=$(docker inspect -f '{{json .HostConfig.PortBindings}}' "$(compose ps -q "$1")")
  echo "$1: portas publicadas = $bindings"
  [ "$bindings" = '{}' ] || [ "$bindings" = null ]
}
no_http() { if curl -s --max-time 3 -o /dev/null "$1"; then return 1; fi; }
no_port() { if nc -z -w 3 127.0.0.1 "$1"; then return 1; fi; }
not_in_file() { if grep -qF "$1" "$2"; then return 1; fi; }
closed() {
  no_http http://127.0.0.1:3000/health || die 'a porta 3000 da API está aberta'
  no_port 5432 || die 'a porta 5432 do banco está aberta'
}
closed
for service in db api; do
  no_bindings $service || die "$service publica porta"
done
for service in api caddy; do
  uid=$(compose exec -T $service id -u </dev/null)
  echo "$service: uid $uid"
  [ "$uid" != 0 ]
done
[ "$(docker inspect -f '{{.State.Health.Status}}' "$(compose ps -q api)")" = healthy ]

step 'X-Forwarded-For forjado não vale'
client=$(docker run --rm --network "${project}_web" --entrypoint node "$project-api" --input-type=module -e "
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
not_in_file 203.0.113.9 "$work/api.log" || die 'o IP forjado apareceu no log da API'

step 'com a proteção quebrada de propósito, as verificações reprovam'
cat >"$work/quebrado.yml" <<'YML'
services:
  api:
    environment:
      TRUST_PROXY: 172.30.99.0/24
    ports: ['127.0.0.1:3000:3000']
  db:
    ports: ['127.0.0.1:5432:5432']
    networks: [db, web]
YML
compose -f "$work/quebrado.yml" up -d
wait_ready
# Prova que cada linha abaixo falhou pelo motivo certo, e não por acaso.
rejects() {
  if "$@"; then die "a verificação deixou passar: $*"; fi
  echo "reprovou como devia: $*"
}
rejects no_http http://127.0.0.1:3000/health
rejects no_port 5432
rejects no_bindings api
rejects no_bindings db
docker run --rm --network "${project}_web" --entrypoint node "$project-api" --input-type=module -e "
  await fetch('http://api:3000/prova-quebrada', { headers: { 'x-forwarded-for': '203.0.113.9' } });
"
sleep 1
compose logs --no-color api >"$work/broken.log"
rejects not_in_file 203.0.113.9 "$work/broken.log"
compose up -d
wait_ready
closed

sql() {
  compose exec -T db psql -U fluengo -d fluengo -v ON_ERROR_STOP=1 -qtAc "$1" </dev/null
}

step 'backup, alteração, restauração'
sql "create table prova (valor text); insert into prova values ('original')"
sh "$infra/backup.sh"
dump=$(find "$BACKUP_DIR" -name 'fluengo-*.dump')
ls -l "$dump"
sql "update prova set valor = 'alterado'; create table criada_depois (id int)"
echo "antes de restaurar: $(sql 'select valor from prova')"
sh "$infra/restore.sh" --sim "$dump"
value=$(sql 'select valor from prova')
echo "depois de restaurar: $value"
[ "$value" = original ]
[ -z "$(sql "select to_regclass('criada_depois')")" ]
ls -l "$BACKUP_DIR"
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
