#!/bin/bash
# Gera leitor-psd.js (13 MB) a partir do PhotoCraft. Uso: montar.sh <pasta com o clone do PhotoCraft>
# Precisa de: rust com o alvo wasm32-unknown-unknown e wasm-bindgen-cli 0.2.130
set -euo pipefail
aqui=$(cd "$(dirname "$0")" && pwd); pc=$(cd "$1" && pwd); tmp=$(mktemp -d)
mkdir -p "$pc/apps/encarte-psd" && cp -r "$aqui/encarte-psd/." "$pc/apps/encarte-psd/"
grep -q 'profile.wasmpsd' "$pc/Cargo.toml" || git -C "$pc" apply "$aqui/photocraft-workspace.patch"
(cd "$pc" && cargo build --profile wasmpsd -p encarte-psd --lib --target wasm32-unknown-unknown)
wasm-bindgen --target no-modules --no-typescript --out-dir "$tmp" --out-name enc "$pc/target/wasm32-unknown-unknown/wasmpsd/encarte_psd.wasm"
python3 - "$aqui" "$tmp" <<'P'
import base64, gzip, sys
aqui, tmp = sys.argv[1:]
wasm = gzip.compress(open(f'{tmp}/enc_bg.wasm', 'rb').read(), 9, mtime=0)
js = open(f'{aqui}/leitor.js').read().replace('/*__GLUE__*/', open(f'{tmp}/enc.js').read()).replace('__WASM__', base64.b64encode(wasm).decode())
open(f'{aqui}/leitor-psd.js', 'w').write(js)
print('leitor-psd.js', len(js), 'bytes')
P
rm -r "$tmp"
