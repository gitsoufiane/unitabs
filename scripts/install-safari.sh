#!/usr/bin/env bash
# Installs the Safari build zip into /Applications, the same way a user does, and removes stale UniTabs copies.
set -euo pipefail
cd "$(dirname "$0")/.."

version=$(jq -r .version manifest.json)
zip="dist/UniTabs-safari-${version}.zip"
test -f "$zip" || { echo "missing $zip; run: bash scripts/build-safari.sh" >&2; exit 1; }
lsregister=/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister

echo "Installing UniTabs ${version} for Safari into /Applications"
pkill -x UniTabs || true # not running is fine
"$lsregister" -dump | awk '/path:.*\/UniTabs\.app \(/{sub(/^path: +/, ""); sub(/ \(0x[0-9a-f]+\)$/, ""); print}' | sort -u |
  while IFS= read -r stale; do
    [[ "$stale" == /Applications/UniTabs.app ]] && continue
    echo "Unregistering stale copy: $stale"
    "$lsregister" -u "$stale" || true # path may already be gone
  done
rm -rf /Applications/UniTabs.app
ditto -x -k "$zip" /Applications
"$lsregister" -f -R /Applications/UniTabs.app
open /Applications/UniTabs.app
sleep 3

count=$(pluginkit -m -p com.apple.Safari.web-extension | grep -c 'com.schaoufi.UniTabs.Extension' || true)
echo "UniTabs extensions macOS knows: $count"
[[ "$count" == 1 ]] || { echo "expected exactly 1 UniTabs extension" >&2; exit 1; }
