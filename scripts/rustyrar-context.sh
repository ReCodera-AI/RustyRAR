#!/bin/sh
# RustyRAR Linux context-menu helper.
# Usage: rustyrar-context <action> <file>...
# Actions: extract-here | extract-to-folder | test | compress-zip | compress-7z |
#          compress-rar | add
set -eu

ACTION="${1:-}"
shift || true

APP="${RUSTYRAR_APP:-rustyrar-desktop}"
CLI="${RUSTYRAR_CLI:-rustyrar}"

case "$ACTION" in
  extract-here)
    for f in "$@"; do "$APP" extract --here "$f"; done
    ;;
  extract-to-folder)
    for f in "$@"; do "$APP" extract --to-folder "$f"; done
    ;;
  test)
    for f in "$@"; do "$APP" test "$f"; done
    ;;
  compress-zip|compress-7z|compress-rar)
    case "$ACTION" in
      compress-zip) ext=zip ;;
      compress-7z) ext=7z ;;
      compress-rar) ext=rar ;;
    esac
    if [ "$#" -eq 1 ]; then
      base="$(basename "$1")"
      dir="$(dirname "$1")"
      out="$dir/$base.$ext"
    else
      dir="$(dirname "$1")"
      out="$dir/Archive.$ext"
    fi
    # Avoid overwriting an existing archive.
    i=2
    while [ -e "$out" ]; do
      case "$ACTION" in
        compress-zip) out="$dir/Archive$i.zip" ;;
        compress-7z) out="$dir/Archive$i.7z" ;;
        compress-rar) out="$dir/Archive$i.rar" ;;
      esac
      i=$((i + 1))
    done
    "$APP" create "$out" "$@"
    ;;
  add)
    "$APP" add "$@"
    ;;
  *)
    echo "Unknown action: $ACTION" >&2
    exit 2
    ;;
esac
