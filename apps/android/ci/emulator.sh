#!/bin/sh
# Só no CI, com o emulador ligado: testes de tela, Macrobenchmark e tempo de abertura.
set -eu
project=apps/android
mkdir -p $project/build
# Se algo falhar, guarda o que o Android registrou sobre o aplicativo.
trap 'adb logcat -d -s AndroidRuntime:E ActivityManager:I >$project/build/logcat.txt || true' EXIT

gradle -p $project --no-daemon :app:connectedDebugAndroidTest \
  -Pandroid.testInstrumentationRunnerArguments.fluengoSmoke=true

gradle -p $project --no-daemon :benchmark:connectedBenchmarkAndroidTest

# Abertura a frio da versão otimizada, medida pelo próprio Android.
adb install -r $project/app/build/outputs/apk/benchmark/app-benchmark.apk
report=$project/build/medidas.txt
echo "Emulador (API 34, x86_64): serve para comparar versões, não vale como aparelho real." >$report
for run in 1 2 3 4 5; do
  adb shell am force-stop app.fluengo
  adb shell am start -W -n app.fluengo/.MainActivity | grep TotalTime | sed "s/^/abertura $run /" >>$report
done
cat $report
cat $report >>"$GITHUB_STEP_SUMMARY"

# A versão de teste abre pedindo o servidor.
gradle -p $project --no-daemon :app:assemblePrevia
adb uninstall app.fluengo >/dev/null || true
adb install $project/app/build/outputs/apk/previa/app-previa.apk
adb shell am start -W -n app.fluengo/.MainActivity >/dev/null
sleep 5
adb shell uiautomator dump /sdcard/tela.xml >/dev/null
adb shell cat /sdcard/tela.xml | grep -q 'Qual é o servidor?'
adb exec-out screencap -p >$project/build/teste-servidor.png

# TEMPORÁRIO (sai no próximo commit): rolagem antes e depois, alternadas na mesma máquina.
before=645ada5ffc27c563bc6dd367952a431949a91960
git fetch -q --depth 1 origin $before
git worktree add -q /tmp/antes $before
adb uninstall app.fluengo >/dev/null || true
for round in 1 2; do
  for side in antes depois; do
    root=.
    if [ $side = antes ]; then root=/tmp/antes; fi
    gradle -p $root/$project --no-daemon :benchmark:connectedBenchmarkAndroidTest \
      -Pandroid.testInstrumentationRunnerArguments.class=app.fluengo.benchmark.ScrollBenchmark
    mkdir -p $project/build/comparacao/$side-$round
    find $root/$project/benchmark/build/outputs/connected_android_test_additional_output \
      \( -name '*benchmarkData.json' -o -name '*.perfetto-trace' \) \
      -exec cp {} $project/build/comparacao/$side-$round/ \;
    adb uninstall app.fluengo >/dev/null || true
  done
done
