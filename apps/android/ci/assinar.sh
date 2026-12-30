#!/bin/sh
# Só no CI: troca a assinatura do APK pela chave fixa e confere o certificado.
# Uso: assinar.sh <apk> <arquivo com o SHA-256 esperado do certificado>
# Lê ASSINATURA_P12 (PKCS12 em base64, apelido `fluengo`) e ASSINATURA_SENHA do ambiente.
# O APK só é substituído depois de conferido.
set -eu
umask 077
apk=$1
expected=$(tr -d '[:space:]' <"$2")
: "${ASSINATURA_P12:?falta a chave de assinatura}" "${ASSINATURA_SENHA:?falta a senha da chave}"

signer=$(ls "$ANDROID_HOME"/build-tools/*/apksigner | sort -V | tail -n 1)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

printf %s "$ASSINATURA_P12" | base64 -d >"$tmp/chave.p12"
"$signer" sign --ks "$tmp/chave.p12" --ks-type PKCS12 --ks-key-alias fluengo \
  --ks-pass env:ASSINATURA_SENHA --out "$tmp/app.apk" "$apk"
"$signer" verify --print-certs "$tmp/app.apk" >"$tmp/certificados.txt"
actual=$(sed -n 's/.*certificate SHA-256 digest: *//p' "$tmp/certificados.txt" | sort -u)
if [ -z "$expected" ] || [ "$actual" != "$expected" ]; then
  echo "Certificado inesperado: $actual" >&2
  exit 1
fi
cat "$tmp/app.apk" >"$apk"
echo "Assinado com o certificado $actual"
