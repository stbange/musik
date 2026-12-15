#!/bin/sh
set -eu
build=${1:-build-web}
emcmake cmake -B "$build" -DCMAKE_BUILD_TYPE=Release
cmake --build "$build" --parallel 4
cp "$build/musik.wasm" "$build/musik.js" "$build/audio.wasm" docs/
node tests/catalog.cjs
