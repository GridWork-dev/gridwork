# Try GridWork locally

GridWork is an archived experiment. Start with `gwk-cert` if you only have a Rust toolchain. The kernel walkthrough needs Rust 1.94 or newer, Docker, Git, OpenSSL and Bash on Linux. Run from the root of a checkout with no existing container named `gridwork-quickstart`. The example allocates its own loopback port, database, home and socket. Use a clean shell and keep the whole block in one Bash invocation.

The published 0.0.3 release keeps the Flow view empty because of a bug. The walkthrough below builds from source with the fix.

```bash
(
  set -eu
  umask 077
  unset GWK_ADMIN_DATABASE_URL
  cargo build --locked -p gridwork
  gw_bin="$(realpath "${CARGO_TARGET_DIR:-$PWD/target}")/debug/gw"
  revision="$(git rev-parse HEAD)"
  demo="$(mktemp -d)"
  container=${GRIDWORK_DEMO_CONTAINER:-gridwork-quickstart}
  daemon_pid=
  started=
  cleanup() {
    if [ -n "$daemon_pid" ]; then
      kill "$daemon_pid" 2>/dev/null || true
      wait "$daemon_pid" 2>/dev/null || true
    fi
    if [ -n "$started" ]; then
      docker stop "$container" >/dev/null
    fi
    rm -r -- "$demo"
  }
  trap cleanup EXIT

  admin_password="$(openssl rand -hex 24)"
  runtime_password="$(openssl rand -hex 24)"
  (
    read -r POSTGRES_PASSWORD <<< "$admin_password"
    export POSTGRES_PASSWORD
    docker run --rm -d --name "$container" -p 127.0.0.1::5432 \
      -e POSTGRES_PASSWORD postgres:16 >/dev/null
  )
  started=1
  for attempt in {1..100}; do
    if docker exec "$container" pg_isready -h 127.0.0.1 -U postgres >/dev/null; then
      break
    fi
    sleep 0.2
  done
  docker exec "$container" pg_isready -h 127.0.0.1 -U postgres >/dev/null
  printf "CREATE ROLE gridwork LOGIN PASSWORD '%s';\nCREATE DATABASE gridwork;\n" \
    "$runtime_password" |
    docker exec -i "$container" psql -X -U postgres -d postgres -v ON_ERROR_STOP=1

  binding="$(docker port "$container" 5432/tcp)"
  export HOME="$demo/home" XDG_CONFIG_HOME="$demo/home/.config"
  export XDG_DATA_HOME="$demo/home/.local/share" XDG_RUNTIME_DIR="$demo/run"
  mkdir -m 700 "$HOME" "$XDG_RUNTIME_DIR"
  export GWK_SOCKET_PATH="$XDG_RUNTIME_DIR/gwk.sock" GWK_BLOB_ROOT="$demo/blobs"
  export GWK_BLOB_KEK="$(openssl rand -base64 32)" GWK_BLOB_KEK_ID=demo
  export GWK_PUBLIC_REVISION="$revision"

  GWK_ADMIN_DATABASE_URL="postgres://postgres:$admin_password@$binding/gridwork" \
    GWK_RUNTIME_ROLE=gridwork "$gw_bin" admin init
  export GWK_DATABASE_URL="postgres://gridwork:$runtime_password@$binding/gridwork"
  "$gw_bin" daemon &
  daemon_pid=$!
  for attempt in {1..100}; do
    if "$gw_bin" kernel health --json >/dev/null 2>&1; then
      break
    fi
    sleep 0.2
  done
  "$gw_bin" kernel health --json
  "$gw_bin" tui --motion off
)
```

Health should print `{"ready":true,"sealed":true,"type":"health"}`. The console opens on an empty kernel. Use `:` to pick a view or `q` to quit. Quitting ends the example and removes its database.

The schema owner initializes the database and grants a pre-created runtime role. The daemon refuses the admin credential in its environment and checks that its runtime login cannot rewrite history. Business commands only work after the irreversible activation of that database. For a walkthrough with activity, see [how to reproduce the demo](demo.md).

## Command behaviour

Finding output from `gwk-cert` is typed JSON on stdout and the summary is on stderr. Its exit codes are 0 for certified, 1 for findings and 2 for usage. It takes one filename. `--help` is treated as a filename.

The `gw` CLI renders attempt, session and terminal lists and the cost rollup as tables on a terminal. Use `--json` for a supported non-interactive command or pipe stdout for machine-readable output. Its exit codes are 0 for success, 2 for usage, 3 for refused, 4 for not found, 5 for unavailable, 6 for failed verification and 10 for a CLI fault. `gw board`, `gw event tail` and `gw term attach` enter the console on a specific view on a terminal. See the [operations notes](operations.md) for recovery, backup and shutdown.
