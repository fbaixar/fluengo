# Aplicativo Android

Nativo, em Kotlin e Jetpack Compose, em `apps/android` (projeto Gradle próprio, fora dos workspaces npm). Só funciona com internet. Sem SDK de anúncio ou estatística e sem identificador do aparelho.

## Camadas

| Pacote (`app.fluengo`) | O que faz | Depende de Android? |
|---|---|---|
| `domain` | Correção simples, andamento da lição, XP e fase de quem estuda sem conta | Não |
| `data` | Formatos da API, cliente HTTP, o que fica guardado, fila de envio, sessão | Só o armazenamento e o Keystore |
| `device` | Voz, reconhecimento de fala, rede, vibração | Sim |
| `ui` | Tema, telas e navegação | Sim |

Dependências: Compose e AndroidX, coroutines, kotlinx.serialization e OkHttp (todas Apache 2.0). Fonte Nunito (OFL, `apps/android/licenses`).

## Telas desta parte

Idioma de quem fala → curso → trilha da floresta → lição (os nove tipos de passo) → resultado → trilha. Conta: criar (com código por e-mail), entrar e sair. O gesto de voltar na lição faz o mesmo que o X do site: volta à trilha, e a lição é retomada depois.

Trilha, Ninho, Ranking, Histórias e Menu ficam numa barra embaixo (`ui/Tabs.kt`); na lição ela some. Praticar, dúvidas, perfil, lembrete e o resto saem do Menu ou da lição.

## Quem decide o quê

| Assunto | Decide | No aplicativo |
|---|---|---|
| Conteúdo e versão da lição | API | Baixa a cada uso; nada de catálogo guardado |
| XP e progresso com conta | API (`POST /progress/sync`) | Envia eventos com `eventId` único e `x-fluengo-expected-user` |
| XP e fase sem conta | Regras de `packages/learning` | Repetidas em `domain`, provadas pelos casos de paridade |
| Correção de escolha, ordem, escrita e pares | Regras; a API corrige de novo | Repetidas em `domain`, provadas pelos casos de paridade |
| Correção de fala | API (`POST /grade/speech`) | Só manda a transcrição; a leitura de números não é repetida |

### Paridade

`packages/learning/src/parity.test.ts` gera `apps/android/parity/cases.json` a partir do TypeScript (correção, sessão, XP e amostras dos contratos). O `npm test` falha se o TypeScript mudar sem o arquivo ser regerado; os testes do Kotlin falham se o arquivo mudar sem o Kotlin acompanhar.

## Sessão

`client: "android"` devolve o token Bearer. Ele e o identificador de aparelho conhecido ficam cifrados com uma chave AES do Android Keystore, e o aplicativo não participa do backup. `data/AppIdentity.kt` é o ponto único de plataforma, versão e token de registro do aparelho.

O aplicativo registra a instalação (`docs/dispositivos.md`) ao abrir e depois de entrar, cadastrar, recuperar a senha, sair e excluir a conta. Isso liga a sessão ao aparelho na lista de Perfil. O registro nunca bloqueia nada: sem resposta, tenta na próxima vez. Sem conta, o aplicativo abre as duas primeiras lições de cada curso (`needsAccount`); a terceira, as histórias, a revisão e a chamada mostram o convite. A `visit` não é guardada, porque o que o visitante faz no aplicativo fica só no aparelho até alguém entrar.

## De quem é o progresso

Cada lição aberta pertence a quem a abriu, mesmo que a sessão vença no meio: o que for feito fica em nome dessa conta e sobe quando ela entrar de novo (`x-fluengo-expected-user`, a regra do site). Entrar com outra conta não leva nada dela. O que foi feito sem conta passa, numa gravação só, para a primeira conta que entrar, como a visita de `docs/dispositivos.md`.

Resposta, conclusão, XP de visitante e andamento da lição são gravados numa edição só, antes de qualquer envio; o `eventId` sai do que está gravado, então repetir depois de o processo morrer usa o mesmo identificador.

Na entrada, o andamento do visitante e o da conta nunca se misturam: execução e fala ficam ou saem juntas. Se só um existe, ele fica; se os dois existem na mesma versão da lição, vale o que tem menos passos pela frente e, no empate, o gravado por último. Em versões diferentes vale o gravado por último, porque o da versão antiga não pode mais ser retomado. As respostas já dadas pelos dois continuam na fila, cada uma com o seu `eventId`. A escolha e o descarte entram na mesma edição.

## Servidor na versão de teste

A variante `previa` (o APK que o CI publica) pede o endereço na primeira abertura, aceita só `https`, confere `/health`, guarda no aparelho e permite trocar em Conta. Cada servidor tem conta, token e fila separados. A tela e os textos existem só em `app/src/previa`; a versão de publicação usa o endereço da compilação e o CI confere que a tela não vai nela.

## Rolagem da trilha

Nos rastros do emulador, a linha principal (composição, medida e gravação do desenho) usa cerca de 1,2 ms de CPU por quadro; o custo que sobra se concentra no RenderThread, no caminho gráfico emulado. Não é só espera pela GPU: em `rcCreateSyncKHR`, a maior parte do tempo é execução na própria CPU virtual. Parar o vento na rolagem e tirar uma pintura de tela inteira não mudaram o resultado numa comparação alternada na mesma máquina (CPU por quadro, mediana: 65 ms antes, 64 ms depois). Medida de fluidez só vale em aparelho real.

## Rede

Sem rede validada, a tela "Sem internet" cobre o que estiver aberto e sai sozinha quando a rede volta. O que já foi respondido fica guardado e sobe uma vez: o `eventId` é criado junto com a resposta e o servidor ignora repetição.

## Compilar

Só pelo GitHub Actions (`.github/workflows/android.yml`); veja `apps/android/README.md`.

## Chamada com o Flui

Conversar pede conta: as rotas levam a sessão, e o servidor limita por conta (60 pedidos por dia), por IP e no total do dia.

As regras de `apps/web/src/call/machine.ts` estão repetidas em `domain/Call.kt`, sem depender do Android; `ui/Call.kt` liga a voz, o microfone e as rotas `/conversation/*`. O item do menu só aparece quando `GET /conversation/status` diz que o serviço está ligado, e nada é enviado antes do aviso ser aceito. O microfone é pedido nesse toque; negado, ou sem reconhecimento no aparelho, a conversa segue por escrito. Segundo plano, falta de rede e saída da tela calam a voz e fecham o microfone; girar o aparelho não interrompe. A conversa fica só na memória, até a tela fechar.

## Partes seguintes

Progresso de visitante no servidor (com `visit`) e os consentimentos de estatística e publicidade.
