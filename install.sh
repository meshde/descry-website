#!/bin/sh
# Descry installer for macOS (Apple Silicon).
#
#   curl -fsSL https://descry-website.pages.dev/install.sh | sh
#
# Downloads the latest Descry release from GitHub, installs it into
# /Applications (or ~/Applications if /Applications isn't writable),
# replacing any existing copy, and launches it. Downloading with curl
# means macOS doesn't quarantine the app, so there's no Gatekeeper
# prompt and no need to run xattr afterwards.
#
# Environment overrides (mainly for testing):
#   DESCRY_INSTALL_DIR  install somewhere other than /Applications
#   DESCRY_NO_OPEN=1    don't launch the app after installing

set -eu

APP_NAME="Descry.app"
URL="https://github.com/meshde/descry-releases/releases/latest/download/Descry.app.tar.gz"

say() { printf '%s\n' "$*"; }
fail() { printf 'Error: %s\n' "$*" >&2; exit 1; }

[ "$(uname -s)" = "Darwin" ] || fail "Descry is a macOS app. This installer only runs on macOS."

# Under Rosetta, uname -m reports x86_64, so ask the hardware directly.
if [ "$(sysctl -n hw.optional.arm64 2>/dev/null || echo 0)" != "1" ]; then
  fail "Descry currently supports Apple Silicon Macs only."
fi

if [ -n "${DESCRY_INSTALL_DIR:-}" ]; then
  DEST_DIR="$DESCRY_INSTALL_DIR"
elif [ -w /Applications ]; then
  DEST_DIR="/Applications"
else
  DEST_DIR="$HOME/Applications"
fi
mkdir -p "$DEST_DIR"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

say "Downloading the latest Descry release..."
curl -fSL --progress-bar "$URL" -o "$TMP/descry.tar.gz" || fail "Download failed."
tar -xzf "$TMP/descry.tar.gz" -C "$TMP" || fail "Couldn't unpack the download."
[ -d "$TMP/$APP_NAME" ] || fail "The download didn't contain $APP_NAME."

# Quit a running copy so it isn't replaced out from under itself.
if pgrep -xq Descry; then
  say "Quitting the running copy of Descry..."
  osascript -e 'quit app "Descry"' >/dev/null 2>&1 || true
  i=0
  while pgrep -xq Descry && [ "$i" -lt 10 ]; do sleep 1; i=$((i + 1)); done
  pgrep -xq Descry && fail "Descry is still running. Quit it and run the installer again."
fi

rm -rf "${DEST_DIR:?}/$APP_NAME"
mv "$TMP/$APP_NAME" "$DEST_DIR/$APP_NAME"

VERSION="$(defaults read "$DEST_DIR/$APP_NAME/Contents/Info" CFBundleShortVersionString 2>/dev/null || echo "")"
say "Installed Descry${VERSION:+ $VERSION} to $DEST_DIR/$APP_NAME"

if [ "${DESCRY_NO_OPEN:-}" != "1" ]; then
  open "$DEST_DIR/$APP_NAME"
fi
