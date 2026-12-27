# Fluengo

Inglês e espanhol colombiano grátis para brasileiros, no site e no Android.

- [Design da primeira versão](docs/DESIGN.md)
- [Formato do conteúdo](docs/CONTEUDO.md)
- [Regras de trabalho](AGENTS.md)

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

## Estrutura

| Caminho                  | Conteúdo                                  |
| ------------------------ | ----------------------------------------- |
| `packages/contracts`     | Esquemas Zod e tipos do conteúdo e da API |
| `packages/learning`      | Correção de respostas                     |
| `packages/content-check` | Validador de `content/`                   |
| `apps/api`               | API Fastify                               |
| `apps/web`               | Site React com Vite                       |
