# Regras do repositório Fluengo

Leia também `docs/DESIGN.md` (o que construir) e `docs/CONTEUDO.md` (formato das lições).

## Antes de planejar
1. Consulte a Codebase Memory (MCP `codebase-memory-mcp`, ou `codebase-memory-mcp cli`). Indexe o seu worktree se ele ainda não estiver indexado. Se a ferramenta falhar, relate o erro exato e siga com leitura direta.
2. Use as habilidades Superpowers: plano curto, teste antes do código, verificação antes de declarar pronto. A especificação da tarefa já está aprovada: não peça nova aprovação de design. Dúvida que bloqueie vai para o coordenador com `ask`.

## Trabalho
- Um worktree, um branch `feat/...`, `fix/...`, `content/...` ou `docs/...` e um PR por tarefa. Nunca faça push em `main` nem merge: quem junta é o coordenador.
- Commits pequenos, no padrão Conventional Commits, em português.
- Edite só os caminhos permitidos na tarefa. Precisa de outro? Pergunte.
- Não copie código, textos, histórias ou imagens de `inglesparatodos.net` nem de outros cursos.
- Nada de segredo, e-mail pessoal ou caminho com nome de usuário em arquivos, commits ou PRs.
- Dependência nova precisa de licença permissiva e justificativa no PR. Nenhum serviço pago.

## Este computador tem pouca memória (12 GB, com 4 workers)
- Rode um comando pesado por vez: build, navegador de teste, Gradle ou instalação. Testes leves independentes podem rodar juntos.
- Limite: Vitest com 2 processos, Playwright com 1, Gradle com `--no-daemon --max-workers=2` e heap de 1536 MB.
- Encerre todo servidor e navegador que você iniciar. Não encerre processos que não são seus.

## Pronto significa
- `npm run check` (tipos, lint e formatação) e os testes afetados passam, com a saída resumida no PR.
- Tela nova: conferida em 390 px e 1280 px, claro e escuro, por teclado, com capturas citadas no PR.
- O PR diz o que mudou, como foi testado e **o que não foi testado**.
- Falha é relatada com a mensagem exata. Nunca pule, enfraqueça ou apague um teste para passar.
