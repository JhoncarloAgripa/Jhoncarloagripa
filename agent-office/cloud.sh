#!/bin/sh
# Opens the office on a GitHub Codespace, so it works from a phone with no computer.
cd "$(dirname "$0")" || exit 1
up() { node -e 'fetch("http://localhost:4747/api/state").then(r=>process.exit(r.ok?0:1),()=>process.exit(1))'; }
if ! up; then
  mkdir -p data
  setsid nohup node server.js >data/server.log 2>&1 </dev/null &
  for i in 1 2 3 4 5 6 7 8 9 10; do sleep 1; up && break; done
fi
if [ "$1" = link ]; then
  if up; then
    printf '\n  Your office is open. Tap this link:\n\n  https://%s-4747.%s\n\n' "$CODESPACE_NAME" "${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
  else
    echo "The office did not start:"; tail -n 20 data/server.log
  fi
fi
