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

`client: "android"` devolve o token Bearer. Ele e o identificador de aparelho conhecido ficam cifrados com uma chave AES do Android Keystore, e o aplicativo não participa do backup. `data/AppIdentity.kt` é o ponto único de plataforma, versão e token de registro do aparelho. A API já tem o registro (`docs/dispositivos.md`, `POST /device/registration`), mas o aplicativo ainda não o chama.

## Rede

Sem rede validada, a tela "Sem internet" cobre o que estiver aberto e sai sozinha quando a rede volta. O que já foi respondido fica guardado e sobe uma vez: o `eventId` é criado junto com a resposta e o servidor ignora repetição.

## Compilar

Só pelo GitHub Actions (`.github/workflows/android.yml`); veja `apps/android/README.md`.

## Partes seguintes

Praticar e revisão, Histórias, jogo, ninho e loja (com o filhote desenhado), teste de nível, perfil (senha, exportar, excluir, meta semanal), recuperar senha, chamada com o Flui, registro do aparelho (com consentimento e passagem do visitante).
