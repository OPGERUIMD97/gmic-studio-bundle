#!/bin/bash
# Double-click to start the Safelight G'MIC Studio bridge.
# Leave this window open while you use G'MIC in Safelight. Ctrl+C to stop.

set -e
cd "$(dirname "$0")/bridge"

export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"

echo "========================================"
echo "  G'MIC Studio bridge"
echo "========================================"
echo "Folder: $(pwd)"
echo "Node:   $(command -v node || echo MISSING)"
echo "gmic:   $(command -v gmic || echo MISSING)"
echo ""
echo "Listening on http://127.0.0.1:39217"
echo "Token:  ~/.config/safelight-gmic-bridge/token"
echo "Stop with Ctrl+C"
echo "========================================"
echo ""

exec node src/server.js
