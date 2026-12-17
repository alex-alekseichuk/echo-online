#!/usr/bin/env bash
# The chat client.
# It's based on websocat CLI tool.

set -euo pipefail

name="$(whoami)@$(hostname)"
URL="ws://localhost:8080"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --name)
      if [[ $# -lt 2 ]]; then
        echo "Error: --name requires a value" >&2
        exit 1
      fi
      name="$2"
      shift 2
      ;;
    --url)
      if [[ $# -lt 2 ]]; then
        echo "Error: --url requires a value" >&2
        exit 1
      fi
      URL="$2"
      shift 2
      ;;
    *)
      echo "Unknown option: $1" >&2
      echo "Usage: $0 [--name <name>] [--url <url>]" >&2
      exit 1
      ;;
  esac
done

CHAT_DIR="$HOME/.chat-client"
OFFSET_FILE="$CHAT_DIR/offset"

mkdir -p $CHAT_DIR

# Load the int offset from ~/.chat-client/offset, or use 0 (from the start).
offset=0
if [[ -f "$OFFSET_FILE" ]]; then
  value=$(tr -d '[:space:]' < "$OFFSET_FILE")
  [[ $value =~ ^-?[0-9]+$ ]] && offset=$value
else
  echo "0" > "$OFFSET_FILE"
fi

token=`./generate_jwt.mjs .secret '{"version":"1","userId":"'${name}'","name":"'${name}'"}'`

websocat -b "$URL" \
  -H="Authorization: Bearer $token" \
< <(
#    printf '%s\n' "1" # protocol version
#    printf '%s\n' "$name"
    printf '%s\r\n' "$offset"
    cat
) | while IFS= read -r line; do
  size=$(printf '%s' "$line" | wc -c)
  offset=$((offset + size + 1))
  printf '%s\r\n' "$offset" > "$OFFSET_FILE"
  echo "$line"
done
