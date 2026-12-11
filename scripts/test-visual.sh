#!/bin/sh
# Runs the pixel-baseline visual tests (e2e/visual) inside the pinned Playwright image, so
# font rendering matches the committed baselines on every host OS.
#
#   npm run test:visual                      # compare against the baselines
#   npm run test:visual:update               # record new baselines (--update-snapshots)
#   npm run test:visual -- -g "public"       # extra arguments go to `playwright test`
#
# Needs Docker and the Compose API running (docker compose up -d). Overrides:
#   VISUAL_API_URL      API origin as seen from the container (default: per host OS, below)
#   VISUAL_DOCKER_NETWORK  "host" to share the host network (default on Linux)
#   VISUAL_DOCKER_PLATFORM  e.g. linux/amd64. Rendering can differ between CPU architectures,
#                           so record and compare baselines on the same one (default: native).
set -eu

# Must match the @playwright/test version in package-lock.json.
IMAGE="mcr.microsoft.com/playwright:v1.65.2-noble"
VOLUME="zentask-visual-node-modules"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

case "$(uname -s)" in
  Linux)
    # Linux CI: no host.docker.internal by default; share the host network and its loopback.
    network="${VISUAL_DOCKER_NETWORK:-host}"
    default_api="http://127.0.0.1:8080"
    ;;
  *)
    # Docker Desktop (macOS, Windows): the host is reachable as host.docker.internal.
    network="${VISUAL_DOCKER_NETWORK:-}"
    default_api="http://host.docker.internal:8080"
    ;;
esac
api="${VISUAL_API_URL:-$default_api}"

set -- --project=visual-desktop --project=visual-mobile "$@"
docker_args=""
if [ -n "$network" ]; then docker_args="--network=$network"; fi
if [ -n "${VISUAL_DOCKER_PLATFORM:-}" ]; then
  docker_args="$docker_args --platform=$VISUAL_DOCKER_PLATFORM"
fi

# CI=1 makes Playwright start its own Vite inside the container (no reuse of a host server).
# node_modules lives in a named volume so the Linux binaries never touch the host's copy;
# `npm ci` only runs again when package-lock.json changes.
# shellcheck disable=SC2086
exec docker run --rm --init $docker_args \
  -v "$ROOT:/work" \
  -v "$VOLUME:/work/node_modules" \
  -w /work \
  -e CI=1 \
  -e PLAYWRIGHT_VISUAL=1 \
  -e API_PROXY_TARGET="$api" \
  -e HOST_UID="$(id -u)" \
  -e HOST_GID="$(id -g)" \
  "$IMAGE" \
  sh -c '
    set -e
    lock_hash="$(sha256sum package-lock.json | cut -d" " -f1)"
    if [ "$(cat node_modules/.zentask-lock-hash 2>/dev/null)" != "$lock_hash" ]; then
      npm ci --no-audit --no-fund
      echo "$lock_hash" > node_modules/.zentask-lock-hash
    fi
    status=0
    npx playwright test "$@" || status=$?
    # Files written from the container belong to root; hand them back to the host user.
    for dir in e2e/visual/__screenshots__ test-results playwright-report; do
      if [ -e "$dir" ]; then chown -R "$HOST_UID:$HOST_GID" "$dir"; fi
    done
    exit "$status"
  ' visual-tests "$@"
