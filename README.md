# Fluengo

Inglês e espanhol colombiano grátis para brasileiros, no site e no Android.

- [Design da primeira versão](docs/DESIGN.md)
- [Formato do conteúdo](docs/CONTEUDO.md)
- [Regras de trabalho](AGENTS.md)
- [Instalar numa VPS Linux](docs/VPS.md)

## Rodar localmente

Requer [Node.js 26](https://nodejs.org/) e Git. Na raiz do repositório:

```sh
npm ci
```

Copie o arquivo de ambiente (opcional; os valores já são os padrões).

Windows (PowerShell):

```powershell
Copy-Item .env.example .env
```

Linux:

```sh
cp .env.example .env
```

Depois, igual nos dois sistemas, cada servidor em um terminal:

```sh
npm run dev -w @fluengo/api   # http://127.0.0.1:3000/health
npm run dev -w @fluengo/web   # http://localhost:5173
```

## Comandos

| Comando                 | O que faz                              |
| ----------------------- | -------------------------------------- |
| `npm run check`         | Tipos, lint e formatação               |
| `npm test`              | Testes (Vitest, no máximo 2 processos) |
| `npm run build`         | Build do site em `apps/web/dist`       |
| `npm run content:check` | Valida os JSON de `content/`           |
| `npm run format`        | Aplica a formatação                    |

A API não tem etapa de build: o Node 26 executa o TypeScript diretamente.

## API

Sem `DATABASE_URL`, o desenvolvimento usa PGlite em `.data/pglite` (um processo por vez) e aplica
as migrações sozinho. Os e-mails com os códigos aparecem em `.data/emails`. No PostgreSQL, aplique
as migrações antes de subir:

```sh
npm run db:migrate -w @fluengo/api
```

Depois de mudar `apps/api/src/db/schema.ts`, gere a migração com
`npm run db:generate -w @fluengo/api` e versione o resultado.

Variáveis de ambiente: veja [`.env.example`](.env.example).

| Rota                                                               | Para quê                    |
| ------------------------------------------------------------------ | --------------------------- |
| `GET /health`, `GET /ready`                                        | Processo e banco            |
| `POST /account/registration`, `.../confirm`                        | Cadastro em dois passos     |
| `POST /account/password-reset`, `.../confirm`                      | Recuperação de senha        |
| `POST`, `GET`, `DELETE /session`                                   | Entrar, sessão atual, sair  |
| `DELETE /sessions`                                                 | Sair de todos os aparelhos  |
| `PUT /account/password`, `GET /account/export`, `DELETE /account`  | Senha, exportação, exclusão |
| `GET /courses`, `GET /courses/:courseId`, `GET /lessons/:lessonId` | Catálogo, com ETag          |

Web usa cookie `HttpOnly`; Android manda `Authorization: Bearer <token>`. O catálogo é lido de
`content/` na partida, com as mesmas regras de `npm run content:check`: conteúdo inválido impede o
servidor de subir.

O pedido de código devolve `requestId`, que a confirmação exige junto do código. Depois de entrar, o
aparelho recebe um identificador (cookie na web; `deviceToken` no Android, devolvido no cabeçalho
`x-fluengo-device`), que só lhe dá um contador de tentativas próprio.

| Limite                | Por IP (IPv6: /64) | Por conta e IP | Por conta |
| --------------------- | ------------------ | -------------- | --------- |
| Pedido de código, 1 h | 100                | 5              | 20        |
| Confirmação, 1 h      | 150                | 10             | 30        |
| Entrada, 15 min       | 100                | 10             | 40        |
| Senha atual, 15 min   | 30                 |                | 10        |

Em 24 horas há também: pedido de código, 300 por IP, 15 por conta e IP, 50 por conta e 3000 no
total de todas as contas; confirmação, 600, 40 e 200; aviso de erro, 200 por IP e 2000 no total.

Na entrada, a senha certa devolve a vaga do IP e a da conta: esses dois tetos contam erros.

### Progresso, revisão, loja e filhote

Tudo abaixo exige sessão. As regras e os números são de `packages/learning`; a API guarda e chama.

| Rota                                                   | Para quê                              |
| ------------------------------------------------------ | ------------------------------------- |
| `POST /progress/answers`, `/lessons`, `/stories`       | Corrigir resposta, registrar estudo   |
| `POST /progress/sync`                                  | Lote do que foi feito sem conexão     |
| `GET /progress?course=`, `GET /progress/summary`       | Por idioma e geral                    |
| `PUT /progress/weekly-goal`, `PUT /progress/time-zone` | Meta semanal e fuso                   |
| `GET /review?course=`, `POST /review/answers`          | Fila do dia e resposta                |
| `GET /shop`, `POST /shop/purchases`                    | Loja                                  |
| `GET /flui`, `POST /flui/feed`                         | Filhote e comida                      |
| `PUT /flui/wear`, `PUT /flui/name`                     | Vestir e tirar (`itemId: null`), nome |

- **Fonte da verdade:** a tabela `events`, uma linha por `eventId` e pessoa (chave primária). Não há
  resumo guardado: as funções de `learning` recebem o livro inteiro, e um resumo repetiria as regras.
- **Simultâneos:** todo pedido que grava trava a linha do usuário.
- **Lote:** até 200 eventos, aplicados na ordem de `occurredAt`; a resposta vem na ordem do pedido,
  com `applied`, `duplicate` ou `rejected` e o código. Reenviar não soma de novo. Com `guest: true`,
  a conta que já tem nome de filhote fica com o dela.
- **Horário:** `occurredAt` no futuro conta como agora; anterior a 30 dias conta como 30 dias atrás.
- **Fuso:** IANA, `America/Sao_Paulo` se não informado. Um instante que ainda cai num dia já
  estudado, no fuso em que ele foi contado, continua nesse dia.
- **Versão da lição:** o servidor guarda as versões que publicou. Concluir é aceito em qualquer
  versão. Resposta é corrigida pela versão enviada; versão desconhecida devolve `LESSON_CHANGED`.
- **Revisão:** cada item conta uma vez por dia; antes do vencimento a agenda não anda.
- **Histórias:** `storyId` é o `id` do JSON; só são aceitas as que existem no curso.
- **Meta semanal** sem escolha: 3 dias.
- Gravar progresso: até 1200 pedidos por hora por conta (um lote conta como um) e 3000 por IP.

## Estrutura

| Caminho                  | Conteúdo                                  |
| ------------------------ | ----------------------------------------- |
| `packages/contracts`     | Esquemas Zod e tipos do conteúdo e da API |
| `packages/learning`      | Regras: correção, XP, revisão, loja       |
| `packages/content-check` | Validador de `content/`                   |
| `apps/api`               | API Fastify                               |
| `apps/web`               | Site React com Vite                       |
