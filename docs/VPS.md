# Fluengo numa VPS Linux

Roteiro para colocar o Fluengo no ar. Os comandos são digitados no terminal da VPS, entrando
como `root`, um de cada vez.

## 1. O que você precisa comprar ou criar

| Item    | Detalhe                                                                               |
| ------- | ------------------------------------------------------------------------------------- |
| VPS     | Linux (Ubuntu LTS é uma boa escolha), **2 GB de memória**, 20 GB de disco, IPv4 fixo. |
| Domínio | Por exemplo `seudominio.com`, comprado num registrador.                               |
| SMTP    | Serviço que envia os e-mails com os códigos. Anote servidor, porta, usuário e senha.  |

No painel do domínio, crie um registro **A** apontando para o IPv4 da VPS. **Não crie registro
AAAA** (IPv6): com a configuração atual, todos os visitantes por IPv6 pareceriam a mesma pessoa e
dividiriam o limite de tentativas de entrada.

No painel do provedor de e-mail, siga as instruções de **SPF e DKIM**, senão as mensagens tendem a
cair no spam.

## 2. Instalação

1. Instale o Docker (com o Compose) seguindo <https://docs.docker.com/engine/install/> e o Git:
   `apt-get install -y git`.
2. No firewall da VPS e do provedor, libere só as portas **22** (acesso), **80** e **443**.
3. Em VPS de 2 GB, crie 2 GB de memória de troca, para a construção não faltar memória:

   ```sh
   fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
   echo '/swapfile none swap sw 0 0' >> /etc/fstab
   ```

4. Copie o repositório para `/opt/fluengo`:

   ```sh
   git clone ENDERECO-DO-REPOSITORIO /opt/fluengo
   cd /opt/fluengo
   ```

5. Crie o arquivo de configuração e preencha (cada campo está explicado dentro dele):

   ```sh
   cp infra/.env.example infra/.env
   chmod 600 infra/.env
   nano infra/.env
   ```

6. Suba tudo com um comando (a primeira vez demora alguns minutos):

   ```sh
   docker compose -f infra/compose.yml up -d --build
   ```

Todos os comandos daqui para frente são dados dentro de `/opt/fluengo`.

## 3. Primeiro acesso

1. `docker compose -f infra/compose.yml ps` deve mostrar `db`, `api` e `caddy` em execução.
2. Abra `https://seudominio.com`. O certificado HTTPS é criado sozinho; pode levar um minuto.
3. Abra `https://seudominio.com/api/ready`. Deve aparecer `{"status":"ok"}`.

O e-mail só é testado quando alguém pede um cadastro ou uma senha nova. Se o site desta versão
ainda não tiver a tela de cadastro, teste assim e confira a sua caixa de entrada:

```sh
curl -X POST https://seudominio.com/api/account/registration \
  -H 'Origin: https://seudominio.com' -H 'Content-Type: application/json' \
  -d '{"email":"voce@seudominio.com"}'
```

## 4. Atualizar

```sh
sh infra/backup.sh
git log -1 --oneline        # anote este código: é a versão atual
git pull
docker compose -f infra/compose.yml up -d --build
```

O site fica fora do ar por alguns instantes. As migrações do banco rodam sozinhas, antes da API.

## 5. Voltar uma versão

Use o código anotado antes de atualizar e o backup feito naquele momento:

```sh
git checkout CODIGO-ANOTADO
docker compose -f infra/compose.yml build
sh infra/restore.sh infra/backups/fluengo-AAAAMMDD-HHMMSS.dump
docker compose -f infra/compose.yml up -d
```

A restauração volta os dados ao momento do backup: o que foi feito depois se perde (fica guardado
na cópia `antes-restauracao-...`). Quando quiser voltar às versões novas: `git checkout main` e
siga o item 4.

## 6. Backup agendado

Backup manual:

```sh
sh infra/backup.sh
```

O arquivo vai para `infra/backups`, com data e hora no nome. São guardados 14 dias
(`BACKUP_RETENTION_DAYS` no `.env`). Para rodar todo dia às 3 h, abra o agendador com
`crontab -e` e cole:

```
0 3 * * * cd /opt/fluengo && sh infra/backup.sh >> /var/log/fluengo-backup.log 2>&1
```

Um backup que fica só na VPS se perde junto com ela. De tempos em tempos, copie para o seu
computador (rode no computador):

```sh
scp root@IP-DA-VPS:/opt/fluengo/infra/backups/*.dump .
```

Os arquivos têm dados pessoais (e-mails): guarde em local protegido. Guarde também uma cópia do
`infra/.env`.

## 7. Restaurar

```sh
ls infra/backups
sh infra/restore.sh infra/backups/NOME-DO-ARQUIVO.dump
```

O script confere o arquivo, pede que você digite `RESTAURAR`, para a API, guarda o estado atual em
`antes-restauracao-...` e só então troca o banco. Se algo falhar ao carregar, o banco atual
continua como estava. Essas cópias de segurança não são apagadas sozinhas.

## 8. Levar do seu PC para a VPS

- **Programa e lições:** vão junto com o repositório (item 2). Envie antes suas mudanças ao Git,
  ou copie a pasta sem `node_modules`, `.data` e `.env`.
- **Configuração:** o `.env` do PC é de desenvolvimento. Na VPS, preencha um `infra/.env` novo.
- **Contas criadas no PC:** no modo de desenvolvimento (sem Docker) os dados ficam em `.data` e são
  de teste; eles **não** são levados.
- **Se o PC já rodava este Compose:** faça `sh infra/backup.sh` no PC, copie o arquivo com
  `scp ARQUIVO.dump root@IP-DA-VPS:/opt/fluengo/infra/` e, na VPS, siga o item 7.

## 9. Se algo falhar

Primeiro, veja o estado e as mensagens:

```sh
docker compose -f infra/compose.yml ps -a
docker compose -f infra/compose.yml logs --tail 50 api caddy db migrate
```

| Sintoma                              | O que olhar                                                                |
| ------------------------------------ | -------------------------------------------------------------------------- |
| `preencha ... em infra/.env`         | Falta a variável citada.                                                   |
| Sem HTTPS ou aviso de certificado    | O registro A aponta para a VPS? As portas 80 e 443 estão abertas?          |
| `/api/ready` responde erro           | Logs de `db` e `migrate`.                                                  |
| `password authentication failed`     | A senha do `.env` mudou depois da primeira partida. Volte à anterior.      |
| E-mail não chega                     | Logs da `api` (`falha ao enviar e-mail`), dados SMTP, porta, caixa de spam |
| `Pool overlaps` ao subir             | Outra rede usa `172.30.11.0/24`; troque a faixa no `infra/compose.yml`.    |
| Construção morre sem explicação      | Falta memória: crie a memória de troca do item 2.                          |
| Disco cheio                          | `df -h`; apague backups antigos e rode `docker image prune`.               |

Para parar: `docker compose -f infra/compose.yml down`. **Nunca acrescente `-v`**: isso apaga o
banco e os certificados.
