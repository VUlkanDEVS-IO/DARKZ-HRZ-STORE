#!/bin/bash
# PortMaster launcher for DARKZBLOX on ArkOS/R36S.
set -euo pipefail

GAMEDIR="$(cd "$(dirname "$0")/DARKZBLOX" && pwd)"
cd "$GAMEDIR"
export GODOT_SILENCE_ROOT_WARNING=1
export HOME="${HOME:-$GAMEDIR/.home}"
export XDG_DATA_HOME="${XDG_DATA_HOME:-$GAMEDIR/.local/share}"
export XDG_CONFIG_HOME="${XDG_CONFIG_HOME:-$GAMEDIR/.config}"
mkdir -p "$HOME" "$XDG_DATA_HOME" "$XDG_CONFIG_HOME"

GODOT_BIN="$GAMEDIR/DARKZBLOX.arm64"
GAME_PACK="$GAMEDIR/DARKZBLOX.pck"
if [[ ! -x "$GODOT_BIN" || ! -f "$GAME_PACK" ]]; then
  echo "DARKZBLOX: build ARM64 não encontrado em $GAMEDIR" >&2
  echo "Execute o workflow 'Build DARKZBLOX R36S' para gerar o pacote." >&2
  read -r -t 3 _ || true
  exit 1
fi

# The Godot InputMap reads the controller natively. No keyboard emulation layer is started.
exec "$GODOT_BIN" --main-pack "$GAME_PACK"
