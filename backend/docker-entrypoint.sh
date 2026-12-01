#!/bin/sh
set -e

# If Railway mounts a persistent volume as root while UPLOAD_DIR is configured,
# ensure it is owned by node before immediately dropping privileges.
if [ -n "$UPLOAD_DIR" ] && [ "$(id -u)" = "0" ]; then
  mkdir -p "$UPLOAD_DIR"
  chown -R node:node "$UPLOAD_DIR"
  exec su-exec node "$@"
fi

exec "$@"
