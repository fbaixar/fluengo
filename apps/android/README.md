# Fluengo para Android

Desenho e decisões em [docs/android.md](../../docs/android.md). Projeto Gradle próprio: o `npm` não o constrói.

## Gerar o APK

O workflow **Android** (`.github/workflows/android.yml`) roda em cada PR que mexe aqui, nos contratos ou nas regras.

Para um APK que fale com um servidor seu, rode o workflow à mão (aba _Actions_ → _Android_ → _Run workflow_) e informe `api_url` com um endereço `https`. O botão só aparece depois que o workflow chega à `main`. Pela linha de comando: `gh workflow run Android -f api_url=https://...`.

O endereço é mascarado no registro, mas **fica dentro do APK**, e artefato de repositório público pode ser baixado por quem estiver conectado ao GitHub. Não use um endereço que precise ficar em segredo.

Sem `api_url`, o APK usa `https://api.invalid`: instala e abre, mas não conecta.

## Instalar no celular

1. Na página da execução, baixe o artefato `fluengo-apk` (dura 5 dias) e extraia o `app-release.apk`.
2. No celular (Android 8 ou mais novo), abra o arquivo e autorize a instalação dessa origem; ou, com depuração USB, `adb install -r app-release.apk`.

O APK é assinado com a chave de depuração da máquina que o gerou, que muda a cada execução: para instalar por cima de outro, desinstale antes. Não serve para a Play Store.

## Trocar o endereço da API

Ele entra na compilação, pela propriedade `fluengoApiUrl` ou pela variável `FLUENGO_API_URL`. A versão de publicação só aceita `https`. A de depuração usa `http://10.0.2.2:3000` (o computador visto do emulador) e é a única que aceita HTTP, além da de medição do CI.

## Compilar em outro computador

Com JDK 21, Android SDK 37 e Gradle 9.6 (não há wrapper no repositório):

```sh
gradle -p apps/android --no-daemon --max-workers=2 :app:assembleDebug
gradle -p apps/android --no-daemon --max-workers=2 :app:testDebugUnitTest
```

## Casos de paridade

Depois de mudar correção, sessão, XP ou contratos no TypeScript:

```sh
UPDATE_PARITY=1 npx vitest run packages/learning/src/parity.test.ts
```

e ajuste o Kotlin até os testes passarem.

## Medidas

O CI roda o Macrobenchmark (abertura a frio e rolagem da trilha) e `am start -W` num emulador, e publica o artefato `capturas-e-medidas`. Esses números só comparam versões; a meta de desempenho precisa ser medida em aparelho real, com `gradle -p apps/android :benchmark:connectedBenchmarkAndroidTest`.
