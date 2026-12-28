#!/bin/sh
# Só no CI, com o emulador ligado: testes de tela, Macrobenchmark e tempo de abertura.
set -eu
project=apps/android
mkdir -p $project/build
# Se algo falhar, guarda o que o Android registrou sobre o aplicativo.
trap 'adb logcat -d -s AndroidRuntime:E ActivityManager:I >$project/build/logcat.txt || true' EXIT

gradle -p $project --no-daemon :app:connectedDebugAndroidTest \
  -Pandroid.testInstrumentationRunnerArguments.fluengoSmoke=true \
  -Pandroid.testInstrumentationRunnerArguments.fluengoVideo=true
frames=$(find "$project/app/build/outputs/connected_android_test_additional_output" -name filme-0000.png -print -quit)
test -n "$frames"
folder=$(dirname "$frames")
ffmpeg -loglevel error -y -framerate 1000/64 -i "$folder/filme-%04d.png" \
  -vf scale=540:-2 -c:v libx264 -pix_fmt yuv420p -movflags +faststart "$project/build/fluengo.mp4"
rm "$folder"/filme-*.png
test -s "$project/build/fluengo.mp4"

# Mesmo dispositivo, API, gestos e modo de compilação para a base e o PR.
if [ -d "antes/$project/benchmark" ]; then
  gradle -p "antes/$project" --no-daemon :benchmark:connectedBenchmarkAndroidTest \
    -Pandroid.testInstrumentationRunnerArguments.class=app.fluengo.benchmark.ScrollBenchmark
fi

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
