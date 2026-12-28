# Fluengo para Android

Desenho e decisões em [docs/android.md](../../docs/android.md). Projeto Gradle próprio: o `npm` não o constrói.

## Gerar o APK

O workflow **Android** (`.github/workflows/android.yml`) roda em cada PR que mexe aqui, nos contratos ou nas regras.

O artefato `fluengo-apk` é a **versão de teste** (`app-previa.apk`): otimizada como a de publicação, mas pede o endereço do seu servidor na primeira abertura. Nenhum endereço passa pelo GitHub.

## Instalar no celular

1. Na página da execução, baixe o artefato `fluengo-apk` (dura 5 dias) e extraia o `app-previa.apk`.
2. No celular (Android 8 ou mais novo), abra o arquivo e autorize a instalação dessa origem; ou, com depuração USB, `adb install -r app-previa.apk`.
3. Informe o endereço `https` do servidor. O aplicativo confere `/health` antes de guardar. O certificado precisa ser de uma autoridade que o Android já aceita; certificado próprio não funciona. Para trocar depois, use Conta → Trocar o servidor.

O APK é assinado com a chave de depuração da máquina que o gerou, que muda a cada execução: para instalar por cima de outro, desinstale antes (o que não foi enviado se perde). Não serve para a Play Store.

## Endereço nas outras versões

A de publicação usa o endereço da compilação (propriedade `fluengoApiUrl` ou variável `FLUENGO_API_URL`), só `https`, e não tem a tela do servidor. A de depuração usa `http://10.0.2.2:3000` (o computador visto do emulador) e é a única que aceita HTTP, além da de medição do CI.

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
