#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
GODOT_VERSION="${GODOT_VERSION:-4.8-stable}"
VERSION_TAG="${GODOT_VERSION//-/.}"
WORK="${RUNNER_TEMP:-/tmp}/darkzblox-godot"
EDITOR_DIR="$WORK/editor"
TEMPLATE_DIR="$HOME/.local/share/godot/export_templates/$VERSION_TAG"
mkdir -p "$WORK" "$EDITOR_DIR" "$TEMPLATE_DIR"

curl --fail --location --retry 3 --retry-delay 2 \
  "https://github.com/godotengine/godot-builds/releases/download/${GODOT_VERSION}/Godot_v${GODOT_VERSION}_linux.x86_64.zip" \
  -o "$WORK/godot.zip"
curl --fail --location --retry 3 --retry-delay 2 \
  "https://github.com/godotengine/godot-builds/releases/download/${GODOT_VERSION}/Godot_v${GODOT_VERSION}_export_templates.tpz" \
  -o "$WORK/templates.tpz"
unzip -oq "$WORK/godot.zip" -d "$EDITOR_DIR"
unzip -oq "$WORK/templates.tpz" -d "$WORK/templates"
TEMPLATE_ROOT="$WORK/templates"
if [[ -d "$TEMPLATE_ROOT/templates" ]]; then TEMPLATE_ROOT="$TEMPLATE_ROOT/templates"; fi
cp -a "$TEMPLATE_ROOT/." "$TEMPLATE_DIR/"
GODOT_BIN="$(find "$EDITOR_DIR" -type f -name "Godot_v${GODOT_VERSION}_linux.x86_64" -print -quit)"
[[ -n "$GODOT_BIN" && -f "$GODOT_BIN" ]]
chmod +x "$GODOT_BIN"
"$GODOT_BIN" --version

# Import GLTF and texture resources before packaging them into the game PCK.
"$GODOT_BIN" --headless --editor --path r36s-client --quit
mkdir -p r36s-client/build
"$GODOT_BIN" --headless --path r36s-client --export-release "Linux ARM64" "$ROOT/r36s-client/build/DARKZBLOX.arm64"
[[ -x r36s-client/build/DARKZBLOX.arm64 ]]
[[ -s r36s-client/build/DARKZBLOX.pck ]]
GLIBC_MAX="$(readelf --version-info r36s-client/build/DARKZBLOX.arm64 | sed -nE 's/.*(GLIBC_[0-9.]+).*/\1/p' | sort -Vu | tail -n 1)"
echo "DARKZBLOX ARM64 minimum runtime: ${GLIBC_MAX:-unknown}"

rm -rf dist
mkdir -p dist/ports/DARKZBLOX
cp r36s-client/build/DARKZBLOX.arm64 dist/ports/DARKZBLOX/DARKZBLOX.arm64
chmod +x dist/ports/DARKZBLOX/DARKZBLOX.arm64
cp r36s-client/build/DARKZBLOX.pck dist/ports/DARKZBLOX/DARKZBLOX.pck
cp r36s-client/ports/DARKZBLOX.sh dist/ports/DARKZBLOX.sh
cp r36s-client/ports/DARKZBLOX.gptk dist/ports/DARKZBLOX/DARKZBLOX.gptk
find dist -maxdepth 4 -type f -printf '%p %s bytes\n'
tar -czf DARKZBLOX-R36S-PortMaster.tar.gz -C dist .
