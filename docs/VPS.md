# Fluengo numa VPS Linux

Roteiro para colocar o Fluengo no ar, para quem nunca usou um servidor. Uma **VPS** é um
computador alugado, ligado o tempo todo, que você controla digitando comandos.

**Como ler:** copie um bloco por vez, cole no terminal e aperte Enter. Depois de cada bloco há o
que deve aparecer e o que fazer se não aparecer. Não continue com um erro na tela.

No texto, troque `seudominio.com` pelo seu domínio e `IP-DA-VPS` pelo número que o provedor
informou (algo como `203.0.113.10`).

## 1. O que você precisa comprar ou criar

| Item    | Detalhe                                                                               |
| ------- | ------------------------------------------------------------------------------------- |
| VPS     | **Ubuntu** (versão LTS), **2 GB de memória**, 20 GB de disco, endereço IPv4.          |
| Domínio | Por exemplo `seudominio.com`, comprado num registrador.                               |
| SMTP    | Serviço que envia os e-mails com os códigos. Anote servidor, porta, usuário e senha.  |

No painel do domínio, crie um registro **A** com nome `@` apontando para o IP da VPS. **Não crie
registro AAAA** (IPv6): todos os visitantes por IPv6 pareceriam a mesma pessoa e dividiriam o
limite de tentativas de entrada.

Se quiser que `www.seudominio.com` também funcione, crie outro registro **A** com nome `www` e
preencha `WWW_ADDRESS` no passo 2.7; sem isso, o endereço com `www` não abre o site.

No painel do provedor de e-mail, siga as instruções de **SPF e DKIM**, senão as mensagens tendem a
cair no spam.

## 2. Instalação

### 2.1 Entrar na VPS

No seu computador, abra o PowerShell (Windows) ou o Terminal (Mac/Linux):

```sh
ssh root@IP-DA-VPS
```

- **Deve aparecer:** na primeira vez, uma pergunta terminando em `(yes/no/[fingerprint])?`
  (digite `yes`). Depois, o pedido da senha que o provedor enviou. A senha **não aparece**
  enquanto você digita. No fim, uma linha parecida com `root@nome:~#`.
- **Se não aparecer:** `Permission denied` é senha errada. `Connection timed out` é IP errado ou a
  VPS desligada: confira no painel do provedor.

Tudo daqui em diante é digitado dentro da VPS. Se a conexão cair, entre de novo com o mesmo
comando.

### 2.2 Instalar o Docker e o Git

O Docker é o programa que roda o Fluengo. Cole um bloco de cada vez:

```sh
apt-get update
apt-get install -y ca-certificates curl git nano
```

```sh
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" > /etc/apt/sources.list.d/docker.list
```

```sh
apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
docker compose version
```

- **Deve aparecer:** no fim, `Docker Compose version v2...` (ou um número maior).
- **Se não aparecer:** leia a primeira linha com `E:`. `Could not get lock` significa que a VPS
  ainda está se atualizando sozinha: espere cinco minutos e repita. Outros casos:
  <https://docs.docker.com/engine/install/ubuntu/>.

### 2.3 Firewall

A ordem importa: a porta **22** é a do seu acesso. Libere-a **antes** de ligar o firewall, ou você
fica do lado de fora.

```sh
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw enable
```

- **Deve aparecer:** `Rules updated` a cada linha; em `ufw enable`, uma pergunta (`y` e Enter) e
  `Firewall is active`.
- **Se não aparecer:** `ufw: command not found` pede `apt-get install -y ufw` e repetir o bloco.

Se o painel do provedor também tiver um firewall, libere lá as mesmas portas.

### 2.4 Conferir se as portas do site estão livres

```sh
ss -ltnp | grep -E ':(80|443) '
```

- **Deve aparecer:** **nada**.
- **Se aparecer** uma linha com `apache2` ou `nginx`, a VPS veio com outro servidor de site.
  Desligue o que apareceu e repita o comando:

  ```sh
  systemctl disable --now apache2
  systemctl disable --now nginx
  ```

  `Unit ... does not exist` só quer dizer que aquele não está instalado.

### 2.5 Memória de reserva

Sem isto, a construção pode falhar numa VPS de 2 GB.

```sh
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
free -h
```

- **Deve aparecer:** na linha `Swap`, `2.0Gi`.
- **Se não aparecer:** `Text file busy` significa que já existe memória de reserva; siga adiante.

### 2.6 Baixar o Fluengo

O repositório é público: baixar não pede senha. Nunca coloque nele uma senha ou o `infra/.env`.

```sh
git clone https://github.com/fbaixar/fluengo.git /opt/fluengo
cd /opt/fluengo
ls infra
```

- **Deve aparecer:** `Cloning into '/opt/fluengo'...` e, na lista, `compose.yml`, `backup.sh`,
  `restore.sh`.
- **Se não aparecer:** `already exists and is not an empty directory` quer dizer que já foi
  baixado: rode só `cd /opt/fluengo`.

**Todos os comandos daqui para frente são dados dentro de `/opt/fluengo`.** Depois de entrar na
VPS de novo, comece com `cd /opt/fluengo`.

### 2.7 Configurar

```sh
cp -n infra/.env.example infra/.env
chmod 600 infra/.env
openssl rand -hex 32
nano infra/.env
```

- **Deve aparecer:** uma sequência longa de letras e números (copie: é a senha do banco) e, em
  seguida, o editor `nano` com o arquivo. Cada campo está explicado dentro dele.

Ande com as setas e escreva depois de cada `=`, sem espaços. Para **salvar**: `Ctrl+O` e Enter.
Para **sair**: `Ctrl+X`.

Preencha `DOMAIN`, `POSTGRES_PASSWORD`, `SMTP_HOST`, `MAIL_FROM`, e também **`SMTP_USER` e
`SMTP_PASSWORD`**. Para receber um aviso se o backup diário falhar, preencha também
`BACKUP_ALERT_TO` com o seu e-mail (opcional; usa o mesmo SMTP).

> **Atenção ao SMTP:** sem usuário ou senha o Fluengo **sobe sem avisar nada**, e o problema só
> aparece quando alguém pede um cadastro e o e-mail não chega. Faça o teste do item 3.

### 2.8 Ligar

A primeira vez demora alguns minutos.

```sh
docker compose -f infra/compose.yml up -d --build
```

- **Deve aparecer:** muitas linhas de construção e, no fim, `Container fluengo-db-1 Healthy`,
  `fluengo-api-1 Healthy` e `fluengo-caddy-1 Started`.
- **Se não aparecer:** `preencha ... em infra/.env` é um campo vazio. `address already in use` é o
  passo 2.4. Outros casos: item 10.

## 3. Primeiro acesso

```sh
docker compose -f infra/compose.yml ps
```

- **Deve aparecer:** três linhas, `db`, `api` e `caddy`, com `Up` no estado.
- **Se não aparecer:** veja o item 10.

No navegador, abra `https://seudominio.com` e depois `https://seudominio.com/api/ready`.

- **Deve aparecer:** o site com o nome Fluengo e, no segundo endereço, `{"status":"ok"}`. O
  certificado HTTPS é criado sozinho e pode levar um minuto.
- **Se não aparecer:** confira o registro A (pode demorar algumas horas para valer) e o item 10.

Teste o e-mail, trocando os dois endereços:

```sh
curl -i -X POST https://seudominio.com/api/account/registration \
  -H 'Origin: https://seudominio.com' -H 'Content-Type: application/json' \
  -d '{"email":"voce@seudominio.com"}'
```

- **Deve aparecer:** uma primeira linha com `202`, e o e-mail com o código na sua caixa de entrada
  em poucos minutos.
- **Se não chegar:** olhe o spam e rode
  `docker compose -f infra/compose.yml logs --tail 30 api`. A frase `falha ao enviar e-mail` indica
  dados SMTP errados: corrija com `nano infra/.env` e repita o comando do passo 2.8.

Para dar o papel `admin` a uma conta que já existe (é o que abre o painel), rode na VPS, dentro de
`/opt/fluengo`, trocando o endereço pelo da conta:
`docker compose -f infra/compose.yml exec api npm run admin -w @fluengo/api -- voce@seudominio.com`.
Deve aparecer `Papel admin concedido.`; o comando não mostra o e-mail. Para tirar o papel, use o
mesmo comando com `--remover` depois do e-mail: `... -- voce@seudominio.com --remover`.

## 4. Atualizar

Primeiro o backup:

```sh
cd /opt/fluengo
sh infra/backup.sh
```

- **Deve aparecer:** `Backup gravado em ...`.
- **Se aparecer `Erro:`, não atualize.** Resolva antes (item 10); sem backup não há como voltar.

```sh
git log -1 --oneline
```

**Anote** o código do começo da linha e o nome do arquivo de backup: são o caminho de volta.

```sh
git pull --ff-only
docker compose -f infra/compose.yml pull db
docker compose -f infra/compose.yml build --pull
docker compose -f infra/compose.yml up -d
```

- **Deve aparecer:** a lista do que mudou (ou `Already up to date.`) e, no fim, os contêineres
  `Healthy` e `Started`. O site fica fora do ar por alguns instantes; o banco é atualizado
  sozinho.
- **Se não aparecer:** se o `git pull` falhar, nada mudou. Se a construção falhar, volte a versão
  (item 5).

**Uma vez por mês**, mesmo sem novidade no Fluengo, atualize o sistema e o Docker. O site para por
um minuto:

```sh
apt-get update && apt-get -y upgrade
[ ! -e /var/run/reboot-required ] || reboot
```

O GitHub abre sozinho pedidos de atualização das bibliotecas (`.github/dependabot.yml`). Os de
segurança são para juntar e publicar no mesmo dia.

## 5. Voltar uma versão

Use o código e o arquivo anotados no item 4, um comando de cada vez, só continuando se o anterior
der certo:

```sh
git checkout CODIGO-ANOTADO
docker compose -f infra/compose.yml build
sh infra/restore.sh infra/backups/fluengo-AAAAMMDD-HHMMSS.dump
docker compose -f infra/compose.yml up -d
```

- **Deve aparecer:** no `checkout`, um aviso sobre `detached HEAD` (é normal); no `restore.sh`, o
  pedido para digitar `RESTAURAR` e, no fim, `Restauração concluída.`
- **Se não aparecer:** veja o item 7. O banco só é trocado se o backup for carregado por inteiro.

Os dados voltam ao momento do backup: o que foi feito depois se perde (fica guardado na cópia
`antes-restauracao-...`). Para voltar às versões novas: `git checkout main` e siga o item 4.

## 6. Backup

Manual, quando quiser:

```sh
sh infra/backup.sh
```

Para rodar todo dia às 3 h, abra o agendador:

```sh
crontab -e
```

Se perguntar o editor, digite o número do `nano`. Cole no fim do arquivo, salve (`Ctrl+O`, Enter)
e saia (`Ctrl+X`):

```
0 3 * * * cd /opt/fluengo && sh infra/backup.sh >> /var/log/fluengo-backup.log 2>&1
```

- **Deve aparecer:** `crontab: installing new crontab`.

Com `BACKUP_ALERT_TO` preenchido no `infra/.env`, se o backup agendado falhar você recebe um
e-mail de aviso pelo mesmo SMTP dos códigos. O aviso não depende da API estar no ar: ele sobe um
contêiner temporário da API só para enviar a mensagem. Se o próprio envio falhar, o erro do backup
continua no log (`não foi possível enviar o alerta`). Sem `BACKUP_ALERT_TO` (ou em branco), o
backup agendado falha em silêncio.

No dia seguinte, e depois uma vez por semana, confira:

```sh
ls -lt /opt/fluengo/infra/backups | head -n 4
```

- **Deve aparecer:** no alto, um arquivo `fluengo-...dump` com a data de hoje (ou de ontem, antes
  das 3 h). A data também está no nome.
- **Se o mais recente for antigo:** `tail -n 20 /var/log/fluengo-backup.log` mostra o erro.

São guardados 14 dias (`BACKUP_RETENTION_DAYS` no `.env`). Um backup que fica só na VPS se perde
junto com ela: de tempos em tempos, **no seu computador**, rode:

```sh
mkdir ~/fluengo-segredos
scp "root@IP-DA-VPS:/opt/fluengo/infra/backups/*.dump" ~/fluengo-segredos/
scp root@IP-DA-VPS:/opt/fluengo/infra/.env ~/fluengo-segredos/env-da-vps.txt
```

- **Deve aparecer:** o nome de cada arquivo com `100%`.

Eles têm e-mails e senhas: guarde em local protegido, nunca dentro da pasta do projeto.

## 7. Restaurar

```sh
ls infra/backups
sh infra/restore.sh infra/backups/NOME-DO-ARQUIVO.dump
```

- **Deve aparecer:** a pergunta `Digite RESTAURAR para continuar:` e, no fim,
  `Restauração concluída.`
- **Se não aparecer:** leia a linha que começa com `Erro:`. `não é um backup válido`: escolha outro
  arquivo. `a API NÃO voltou`: o banco foi trocado, mas o site está sem a API; veja o item 10.

O script confere o arquivo, para a API, guarda o estado atual em `antes-restauracao-...` e só então
troca o banco. Antes de religar a API, reaplica as exclusões de conta e as retiradas de
consentimento feitas depois do backup. Se algo falhar ao carregar, o banco atual continua como
estava. Se a conexão cair no meio, ele tenta religar a API e escreve em
`infra/backups/restauracao.log`; entre de novo e confira com o item 3. As cópias
`antes-restauracao-...` seguem o mesmo prazo de guarda dos backups e são apagadas na limpeza
automática.

**Só se o banco atual estiver estragado** e o script parar com
`não foi possível copiar o banco atual`: existe a opção de restaurar sem a cópia. **Tudo o que está
no banco atual e não está no backup se perde.** Confira antes se não é falta de espaço (`df -h`).

```sh
sh infra/restore.sh --sem-copia infra/backups/NOME-DO-ARQUIVO.dump
```

Ele pede `RESTAURAR` e depois `SEM COPIA`.

## 8. Levar do seu PC para a VPS

- **Programa e lições:** vêm do GitHub (passo 2.6). Envie antes suas mudanças para lá.
- **Configuração:** o `.env` do PC é de desenvolvimento. Na VPS, preencha um `infra/.env` novo.
- **Contas criadas no PC:** no modo de desenvolvimento (sem Docker) os dados ficam em `.data` e são
  de teste; eles **não** são levados.
- **Se o PC já rodava este Compose:** faça o backup no PC (`sh infra/backup.sh`, no Git Bash se for
  Windows) e siga os três passos abaixo.

Na VPS, crie a pasta:

```sh
mkdir -p /opt/fluengo/infra/backups
chmod 700 /opt/fluengo/infra/backups
```

No PC, na pasta do projeto, envie o arquivo:

```sh
scp infra/backups/NOME-DO-ARQUIVO.dump root@IP-DA-VPS:/opt/fluengo/infra/backups/
```

Na VPS, restaure:

```sh
cd /opt/fluengo
sh infra/restore.sh infra/backups/NOME-DO-ARQUIVO.dump
```

- **Deve aparecer:** `100%` no envio e `Restauração concluída.` no fim.

## 9. VPS com outro site

Se outro sistema já usa as portas 80 e 443 com um Caddy próprio, em contêiner, o Fluengo fica atrás
dele, sem publicar porta. Pule o passo 2.4 e, no `infra/.env`, escreva também:

```
EDGE_PROXY_CIDR=172.30.12.0/24
```

Suba com os dois arquivos (use os dois também em todos os outros comandos deste guia):

```sh
docker compose -f infra/compose.yml -f infra/compose.proxy.yml up -d --build
```

No `docker-compose` do outro sistema, ligue **só o Caddy dele** à rede do Fluengo e suba de novo
(ligar à mão, com `docker network connect`, se perde quando o contêiner é recriado):

```yaml
services:
  caddy:
    networks:
      - fluengo_borda # acrescente às redes que ele já tem

networks:
  fluengo_borda:
    external: true
```

No Caddyfile do outro sistema, acrescente e recarregue:

```
seudominio.com {
	reverse_proxy fluengo-web:80
}
```

- **Confira o IP:** abra o site pelo celular, fora do Wi-Fi, e veja
  `docker compose -f infra/compose.yml logs --tail 5 api`. O `remoteAddress` precisa ser o IP do
  celular. Se for `172.…`, **não abra ao público**: todos dividiriam o mesmo limite de tentativas e
  uma pessoa bloquearia a entrada das outras.
- **Isolamento:** a rede `fluengo_borda` é só do Fluengo e do Caddy de fora. Não ligue nela os
  contêineres dos outros sistemas.

## 10. Se algo falhar

Primeiro, veja o estado e as mensagens:

```sh
cd /opt/fluengo
docker compose -f infra/compose.yml ps -a
docker compose -f infra/compose.yml logs --tail 50 api caddy db migrate
```

É normal `migrate` aparecer como `Exited (0)`: ele só atualiza o banco e termina.

| Sintoma                            | O que fazer                                                                   |
| ---------------------------------- | ----------------------------------------------------------------------------- |
| `preencha ... em infra/.env`       | Preencha o campo citado (passo 2.7).                                          |
| `address already in use`           | Outro programa usa a porta 80 ou 443 (passo 2.4).                             |
| Sem HTTPS ou aviso de certificado  | O registro A aponta para a VPS? As portas 80 e 443 estão liberadas?           |
| `/api/ready` responde erro         | Veja as mensagens de `db` e `migrate`.                                        |
| `password authentication failed`   | A senha do `.env` mudou depois da primeira partida. Volte à anterior.         |
| E-mail não chega                   | `falha ao enviar e-mail` nas mensagens da `api`: confira os dados SMTP.       |
| `Pool overlaps` ao subir           | No `.env`, escreva `WEB_SUBNET_PREFIX=172.31.77` e suba de novo.              |
| Construção para sem explicação     | Falta memória: passo 2.5.                                                     |
| Disco cheio                        | `df -h` mostra o uso; `docker image prune` libera espaço (responda `y`).      |

Para desligar: `docker compose -f infra/compose.yml down`. **Nunca acrescente `-v`**: isso apaga o
banco e os certificados. O arquivo `infra/smoke.sh` é um teste automático: não o rode na VPS.
