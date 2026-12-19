#!/usr/bin/env bash
# Builds the Safari version from the same src/ as Chrome:
# dist/safari-ext (web extension), dist/safari-xcode (generated Xcode project), dist/UniTabs-safari-<version>.zip (unsigned app).
# Install locally with: bash scripts/install-safari.sh
set -euo pipefail
cd "$(dirname "$0")/.."

version=$(jq -r .version manifest.json)
# Safari 16.4 (the minimum in safari-manifest.jq) runs on macOS 12 and later.
min_macos=12.0
ext=dist/safari-ext
proj=dist/safari-xcode
build=dist/safari-build
out="dist/UniTabs-safari-${version}.zip"
echo "Building UniTabs ${version} for Safari"

rm -rf "$ext" "$proj" "$build" "$out"
mkdir -p "$ext"
cp -R src icons "$ext/"
jq -f scripts/safari-manifest.jq manifest.json > "$ext/manifest.json"

xcrun safari-web-extension-packager "$ext" --project-location "$proj" --app-name UniTabs \
  --bundle-identifier com.schaoufi.UniTabs --swift --macos-only --copy-resources --no-open --no-prompt --force

# Ad-hoc signature ("-"): no Apple account needed. Safari still treats it as unsigned,
# but macOS needs a signature to apply the sandbox, and it rejects extensions without one.
xcodebuild -project "$proj/UniTabs/UniTabs.xcodeproj" -scheme UniTabs -configuration Release \
  -derivedDataPath "$build" -destination 'generic/platform=macOS' ARCHS='arm64 x86_64' ONLY_ACTIVE_ARCH=NO \
  MACOSX_DEPLOYMENT_TARGET="$min_macos" CODE_SIGN_IDENTITY=- CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM= -quiet build

app="$build/Build/Products/Release/UniTabs.app"
test -d "$app/Contents/PlugIns/UniTabs Extension.appex" || { echo "extension missing in app" >&2; exit 1; }
archs=$(lipo -archs "$app/Contents/MacOS/UniTabs")
[[ "$archs" == *arm64* && "$archs" == *x86_64* ]] || { echo "expected arm64 and x86_64, got: $archs" >&2; exit 1; }
codesign -d --entitlements - --xml "$app/Contents/PlugIns/UniTabs Extension.appex" 2>/dev/null \
  | grep -q com.apple.security.app-sandbox || { echo "extension is not sandboxed" >&2; exit 1; }
minos=$(otool -l "$app/Contents/MacOS/UniTabs" | awk '/LC_BUILD_VERSION/{f=1} f&&/minos/{print $2; exit}')
[[ "$minos" == "$min_macos" ]] || { echo "expected minimum macOS $min_macos, got: $minos" >&2; exit 1; }
ditto -c -k --keepParent "$app" "$out"

# macOS registers every built app, and Safari then lists a second UniTabs. Keep only the zip.
lsregister=/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister
"$lsregister" -u "$app" || true # shortcut: fails only when the app was never registered
rm -rf "$build"
echo "Zip: $out ($(wc -c < "$out" | tr -d ' ') bytes)"
