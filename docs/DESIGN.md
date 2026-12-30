# Fluengo: design da primeira versão

## Intenção
Curso gratuito de **inglês** e **espanhol colombiano** para brasileiros, no site e em app Android. Substitui a experiência de um site antigo do mesmo dono, sem reaproveitar código nem conteúdo. Deve ser mais bonito e mais prático: aprender fazendo, em passos curtos, com o mascote Flui.

**Não fazer:** lição em forma de texto longo; botão flutuante cobrindo conteúdo; cabeçalho alto; vidas, punição por pausa, ranking, anúncios ou bloqueio pago; dezenas de conquistas de uma vez.

**Fora desta versão:** publicação em VPS ou Play Store, pagamentos, importação de contas antigas, níveis A2 em diante, chat com IA.

## Abordagens consideradas
1. **Site React + app Android nativo (escolhida em 2026-12-27):** Kotlin e Jetpack Compose, com desenho próprio para Android, rápido e leve. O que o app repete das regras é provado contra casos gerados do TypeScript (`docs/android.md`).
2. Capacitor (escolha anterior, descartada pelo dono): o site dentro de um WebView não é um aplicativo feito para Android.
3. React Native: segunda interface sem o ganho do nativo.
4. Só PWA: não atende ao pedido de app Android.

**Rust:** sem Rust nesta parte. O peso do app está em desenhar na tela e em rede, que o Compose já resolve com código nativo; Rust traria o NDK e uma ponte a mais sem ganho medido. Rever se houver processamento pesado no aparelho, como transcrição de voz local.

## Arquitetura
Monorepo com npm workspaces, TypeScript estrito, Node 26, ES modules.

| Caminho | Responsabilidade |
|---|---|
| `packages/contracts` | Esquemas Zod e tipos da API e do conteúdo. Única fonte dos formatos |
| `packages/learning` | Regras puras: correção, XP, revisão espaçada, teste de nível. Sem rede nem banco |
| `apps/api` | Fastify 5, Drizzle ORM. PostgreSQL em produção; PGlite no desenvolvimento e nos testes locais |
| `apps/web` | React 19, Vite, React Router, PWA |
| `apps/android` | Aplicativo nativo em Kotlin e Compose, projeto Gradle próprio; só funciona com internet |
| `content` | Lições, histórias e teste de nível em JSON |
| `brand` | Arquivos originais da marca |
| `infra` | Dockerfile, Compose, Caddy, backup e restauração para VPS Linux |

O CI repete os testes da API em um PostgreSQL real. Nada pode depender do Windows. Configuração só por variáveis de ambiente, com `.env.example`.

## Funções
- **Entrada:** página inicial, escolha de idioma, experimentar sem conta. Ao criar conta, o progresso feito como visitante é mantido.
- **Sem conta** (decisão do dono, 2026-12-30): as **duas primeiras lições de cada curso** são livres (`guest.lessonsPerCourse`, `guestLessonIds`), com o ninho, a loja, o jogo e o teste de nível. Da terceira em diante, e nas histórias, na revisão e na conversa com o Flui, o site e o aplicativo convidam a criar a conta, e o servidor recusa o mesmo (`ACCOUNT_REQUIRED`; na conversa, 401). O que já estava no aparelho sobe com a conta, mesmo além das duas lições.
- **Conta:** e-mail e senha, sair, trocar senha, recuperar senha, exportar dados e excluir conta. Cadastro e recuperação em dois passos: o pedido responde sempre igual, exista ou não a conta, e a sessão só é emitida ao confirmar o código de 6 dígitos enviado por e-mail (com validade, limite de tentativas e uso único). O código fica preso ao pedido, por um identificador que o aparelho guarda, e não à rede: trocar de Wi-Fi para 4G não o invalida, e o pedido de outra pessoa não o afeta. Se a conta já existe, o e-mail explica como entrar. Sem provedor de e-mail, o envio usa SMTP por variável de ambiente; no desenvolvimento a mensagem vai para um arquivo local ignorado pelo Git.
- **Dois cursos:** a troca de idioma fica no topo. Nível, progresso, revisão e palavras são separados; dias de estudo são da pessoa.
- **Teste de nível:** até 12 perguntas, adaptativo, pode ser pulado. Sugere o ponto de partida, sem trancar as lições anteriores.
- **Lição:** um passo por tela, de 3 a 6 minutos, com barra de progresso, sair e retomar. Ao errar, uma pista e nova tentativa; depois, a resposta explicada. Itens errados voltam no fim.
- **Fala:** compara palavras reconhecidas com a frase; nunca promete avaliar sotaque. Avisa que o reconhecimento pode usar o serviço de voz do aparelho ou navegador, pede permissão só na hora e sempre permite pular sem perda.
- **Áudio:** usa arquivo gravado quando existir; senão, a voz do aparelho no idioma certo (`en-US`; `es-CO`, depois `es-MX`, `es-US`, `es-419`). Sem voz disponível, avisa e mostra o texto.
- **Revisão:** espaçada, no máximo 20 itens por dia.
- **Histórias:** leitura com tradução ao tocar, áudio e perguntas.
- **Jogo:** ligar pares, com as palavras já estudadas.
- **Progresso:** dias de estudo que só aumentam, XP, meta semanal, níveis em ordem (Pré-A1 antes do A1) e as próximas três conquistas.
- **Painel de conteúdo:** administrador vê lições, estado de revisão e problemas relatados, e publica ou retira lições.
- **Sem conexão:** o Fluengo só funciona com internet. Instalado como aplicativo, a casca do site abre sem rede numa tela própria com o Flui, "Sem internet" e tentar de novo, e volta sozinha quando a rede retorna. A conexão é confirmada no servidor, sem depender de `navigator.onLine`; resposta HTTP de erro não é tratada como falta de internet, e servidor fora do ar por mais tempo tem aviso próprio. Se a conexão cai no meio, lição, revisão, história, jogo, teste de nível e loja pausam e continuam de onde estavam; começar algo novo exige conexão. A resposta já dada fica na fila de envio e sobe uma única vez, sem duplicar. Não há cópia offline de cursos, lições ou histórias; a trava de público exige a rede.

## Evolução do Flui e trilha pela floresta
- **Trilha:** o progresso aparece como um caminho pela floresta, um trecho por unidade, com cenário que muda a cada unidade. A trilha mostra o que já foi feito e não tranca o que vem antes.
- **Filhote de cada aluno:** nasce do ovo ao terminar a primeira lição e cresce com o XP total (Ovo, Filhote, Jovem, Adulto, Guardião da Floresta), sem nunca regredir. O Flui adulto da marca continua como professor nas lições.
- **Sementes:** vêm junto com o XP, mais bônus por unidade e por marcos de dias, e compram comida, roupas, penas e decoração do ninho. O XP nunca é gasto. Alguns itens só se ganham.
- **Carinho:** dar comida só aumenta o carinho e libera reações. Não há fome, tristeza, doença, perda por ausência, sorteio pago, caixa surpresa nem dinheiro real.
- **Nome:** a pessoa escolhe de 2 a 12 caracteres (letras, com um espaço ou hífen no meio); guarda-se só essa parte e a tela mostra `<nome>-Flui`, ou `Meu-Flui` sem escolha. Pode trocar quando quiser, sem custo; visitante também escolhe, e o nome acompanha o progresso ao criar a conta. O nome da conta é apenas sugerido, para a pessoa confirmar. Palavras ofensivas são recusadas com gentileza. O nome é privado e só sai do app se a própria pessoa compartilhar.
- Regras e números em `packages/learning` (`config.ts` e `shop-catalog.json`).

## Segurança e privacidade
- Senha com scrypt do Node e sal individual. Sessão opaca, guardada no banco apenas como hash.
- Web: cookie `HttpOnly`, `Secure` em produção, `SameSite=Lax` e verificação de `Origin`. Android: token Bearer em armazenamento protegido pelo Keystore.
- Limite de tentativas em entrada, cadastro e recuperação; respostas que não revelam se um e-mail existe. Conta-se por IP (rede /64 em IPv6), por conta e IP, e por conta, com teto mais alto, para que um só IP não tranque a conta de outra pessoa. Entrada com senha certa não gasta o limite do IP nem o teto da conta, para uma turma na mesma rede conseguir entrar. Um aparelho que já entrou na conta tem contador próprio e não é barrado pelo teto da conta; o identificador dele não autentica nada, expira em 180 dias e é revogado ao trocar ou recuperar a senha e ao sair de todos os aparelhos.
- A lição vai completa ao aplicativo, com respostas, pistas e explicações, para corrigir na hora e sem conta. O servidor corrige de novo com a mesma função e só o resultado dele vale para XP e progresso; não confia no cliente. Eventos de progresso têm ID único, para reenvio seguro, e levam a versão (hash) da lição usada. O teste de nível não envia respostas ao cliente.
- Autorização testada: ninguém lê ou altera dados de outra pessoa; só administrador acessa o painel.
- Coleta mínima. Senha, token e texto falado nunca vão para log.

## Marca
Manual em `brand/Fluengo-Manual.pdf` e páginas em `brand/manual/`.

| Cor | Hex | Uso |
|---|---|---|
| Marinho | `#001443` | Texto e títulos |
| Azul Flui | `#064EF5` | Ações principais, com texto branco |
| Turquesa | `#0CF3CF` | Fundo de marca, com texto marinho |
| Amarelo | `#FFD400` | Conquistas, com texto marinho |
| Branco | `#FFFFFF` | Área de leitura |

- Nunito Bold 700: títulos de 28 a 36 px e botões de 16 px. Nunito Regular 400: texto de 16 px com entrelinha de 24 px. Fonte servida pelo próprio site.
- Logotipo com no mínimo 120 px de largura e margem de metade da altura do "o". Preserve as proporções e o traço amarelo. Prefira branco ou turquesa; no escuro, use uma faixa clara.
- Flui: acenando nas boas-vindas, comemorando em conquistas, pensando nas dicas, lendo nas histórias. Não redesenhe o mascote.
- **Voz:** uma pista por vez; ao corrigir, mostre o próximo passo e incentive outra tentativa.
- Acessibilidade WCAG 2.2 AA, alvos de toque de 44 px, respeito a movimento reduzido. Cor nunca é o único sinal de acerto ou erro.

## Entregas
1. **Onda 1:** base do repositório e contratos; sistema visual; primeira unidade de cada idioma.
2. **Onda 2:** API, contas e progresso; telas de entrada e lição; regras de aprendizagem; mais conteúdo.
3. **Onda 3:** revisão, histórias, jogo, progresso, painel; app Android; infraestrutura; conteúdo restante.
4. **Onda 4:** testes de ponta a ponta, segurança, acessibilidade, revisão de conteúdo, APK e roteiro guiado.

## Aceite
- Visitante faz uma lição, cria conta e mantém o progresso, em cada idioma, no site; na terceira lição, recebe o convite.
- Testes verdes no CI, incluindo PostgreSQL real e construção da imagem Docker.
- APK de teste gerado, com SHA-256 e roteiro guiado de instalação e teste. Sem aparelho conectado, consta como **não testado em aparelho**.
- Conteúdo em espanhol marcado como pendente de revisão por pessoa colombiana até ela acontecer.
