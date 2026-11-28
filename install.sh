#!/bin/sh
# Descry installer for macOS (Apple Silicon).
#
#   curl -fsSL https://descryhq.com/install.sh | sh
#
# Downloads the latest Descry release from GitHub, installs it into
# /Applications (or ~/Applications if /Applications isn't writable),
# replacing any existing copy, and launches it. Downloading with curl
# means macOS doesn't quarantine the app, so there's no Gatekeeper
# prompt and no need to run xattr afterwards.
#
# It reports when an install starts, finishes, or fails to
# https://descryhq.com/api/install-event, so we can count installs. That
# sends only the event name, the installed version, and a failure reason.
# Nothing about you or your machine is sent. Set DESCRY_NO_TELEMETRY=1 to
# turn it off.
#
# Environment overrides:
#   DESCRY_INSTALL_DIR     install somewhere other than /Applications
#   DESCRY_NO_OPEN=1       don't launch the app after installing
#   DESCRY_NO_TELEMETRY=1  don't report install events

set -eu

APP_NAME="Descry.app"
URL="https://github.com/meshde/descry-releases/releases/latest/download/Descry.app.tar.gz"

EVENT_URL="https://descryhq.com/api/install-event"

say() { printf '%s\n' "$*"; }

# Best effort: a short timeout, all output discarded, and never able to
# fail the install. Values are plain ASCII we control, so no JSON escaping.
report() {
  [ "${DESCRY_NO_TELEMETRY:-}" = "1" ] && return 0
  curl -fsS -m 3 -X POST -H "Content-Type: application/json" \
    -d "{\"event\":\"$1\",\"version\":\"${2:-}\",\"reason\":\"${3:-}\"}" \
    "$EVENT_URL" >/dev/null 2>&1 || true
}

# $1 is a short machine-readable reason for analytics, the rest is the message.
fail() {
  reason="$1"; shift
  report install_failed "" "$reason"
  printf 'Error: %s\n' "$*" >&2
  exit 1
}

[ "$(uname -s)" = "Darwin" ] || fail not_macos "Descry is a macOS app. This installer only runs on macOS."

# Under Rosetta, uname -m reports x86_64, so ask the hardware directly.
if [ "$(sysctl -n hw.optional.arm64 2>/dev/null || echo 0)" != "1" ]; then
  fail not_apple_silicon "Descry currently supports Apple Silicon Macs only."
fi

if [ -n "${DESCRY_INSTALL_DIR:-}" ]; then
  DEST_DIR="$DESCRY_INSTALL_DIR"
elif [ -w /Applications ]; then
  DEST_DIR="/Applications"
else
  DEST_DIR="$HOME/Applications"
fi
mkdir -p "$DEST_DIR"

report install_started

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

say "Downloading the latest Descry release..."
curl -fSL --progress-bar "$URL" -o "$TMP/descry.tar.gz" || fail download_failed "Download failed."
tar -xzf "$TMP/descry.tar.gz" -C "$TMP" || fail unpack_failed "Couldn't unpack the download."
[ -d "$TMP/$APP_NAME" ] || fail bad_archive "The download didn't contain $APP_NAME."

# Quit a running copy so it isn't replaced out from under itself.
if pgrep -xq Descry; then
  say "Quitting the running copy of Descry..."
  osascript -e 'quit app "Descry"' >/dev/null 2>&1 || true
  i=0
  while pgrep -xq Descry && [ "$i" -lt 10 ]; do sleep 1; i=$((i + 1)); done
  pgrep -xq Descry && fail still_running "Descry is still running. Quit it and run the installer again."
fi

rm -rf "${DEST_DIR:?}/$APP_NAME"
mv "$TMP/$APP_NAME" "$DEST_DIR/$APP_NAME"

VERSION="$(defaults read "$DEST_DIR/$APP_NAME/Contents/Info" CFBundleShortVersionString 2>/dev/null || echo "")"
say "Installed Descry${VERSION:+ $VERSION} to $DEST_DIR/$APP_NAME"
report install_completed "$VERSION"

if [ "${DESCRY_NO_OPEN:-}" != "1" ]; then
  open "$DEST_DIR/$APP_NAME"
fi
