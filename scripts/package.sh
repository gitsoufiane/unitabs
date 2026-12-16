#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

version=$(jq -r .version manifest.json)
out="dist/unitabs-${version}.zip"
echo "Packaging UniTabs ${version} into ${out}"

rm -f "$out"
mkdir -p dist
zip -q -r -X "$out" manifest.json icons src -x '*.DS_Store'

echo "Files in the package:"
unzip -Z1 "$out"
unzip -Z1 "$out" | grep -qx manifest.json || { echo "manifest.json missing" >&2; exit 1; }
echo "Size: $(wc -c < "$out" | tr -d ' ') bytes"
