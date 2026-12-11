// Runs the pixel-baseline visual tests (e2e/visual) inside the pinned Playwright image, so font
// rendering matches the committed baselines on every host OS (macOS, Windows, Linux).
//
//   npm run test:visual                      # compare against the baselines
//   npm run test:visual:update               # record new baselines (--update-snapshots)
//   npm run test:visual -- -g "public"       # extra arguments go to `playwright test`
//
// Needs Docker and the Compose API running (docker compose up -d). Overrides:
//   VISUAL_API_URL          API origin as seen from the container (default: per host OS, below)
//   VISUAL_DOCKER_NETWORK   "host" to share the host network (default on Linux)
//   VISUAL_DOCKER_PLATFORM  e.g. linux/amd64. Rendering can differ between CPU architectures,
//                           so record and compare baselines on the same one (default: native).
import {spawnSync} from 'node:child_process';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

// Must match the @playwright/test version in package-lock.json.
const IMAGE = 'mcr.microsoft.com/playwright:v1.65.2-noble';
const VOLUME = 'zentask-visual-node-modules';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const env = process.env;

// Linux (CI): no host.docker.internal by default, so share the host network and its loopback.
// Docker Desktop (macOS, Windows): the host is reachable as host.docker.internal.
const linux = process.platform === 'linux';
const network = env.VISUAL_DOCKER_NETWORK ?? (linux ? 'host' : '');
const api =
  env.VISUAL_API_URL ?? (linux ? 'http://127.0.0.1:8080' : 'http://host.docker.internal:8080');

// Files written from the container belong to root. On Linux and macOS hand them back to the
// host user; Windows bind mounts have no owner to fix.
const owner = typeof process.getuid === 'function' ? `${process.getuid()}:${process.getgid()}` : '';

// Runs inside the Linux container. node_modules lives in a named volume so the Linux binaries
// never touch the host's copy; `npm ci` runs again only when package-lock.json changes.
// CI=1 makes Playwright start its own Vite inside the container instead of reusing a host server.
const inner = `
set -e
lock_hash="$(sha256sum package-lock.json | cut -d" " -f1)"
if [ "$(cat node_modules/.zentask-lock-hash 2>/dev/null)" != "$lock_hash" ]; then
  npm ci --no-audit --no-fund
  echo "$lock_hash" > node_modules/.zentask-lock-hash
fi
status=0
npx playwright test "$@" || status=$?
if [ -n "$HOST_OWNER" ]; then
  for dir in e2e/visual/__screenshots__ test-results playwright-report; do
    if [ -e "$dir" ]; then chown -R "$HOST_OWNER" "$dir"; fi
  done
fi
exit "$status"
`;

const args = [
  'run',
  '--rm',
  '--init',
  ...(network ? [`--network=${network}`] : []),
  ...(env.VISUAL_DOCKER_PLATFORM ? [`--platform=${env.VISUAL_DOCKER_PLATFORM}`] : []),
  '-v',
  `${root}:/work`,
  '-v',
  `${VOLUME}:/work/node_modules`,
  '-w',
  '/work',
  '-e',
  'CI=1',
  '-e',
  'PLAYWRIGHT_VISUAL=1',
  '-e',
  `API_PROXY_TARGET=${api}`,
  '-e',
  `HOST_OWNER=${owner}`,
  IMAGE,
  'sh',
  '-c',
  inner,
  'visual-tests',
  '--project=visual-desktop',
  '--project=visual-mobile',
  ...process.argv.slice(2),
];

const result = spawnSync('docker', args, {stdio: 'inherit'});
if (result.error) {
  console.error(`Could not start Docker: ${result.error.message}`);
  process.exit(1);
}
process.exit(result.status ?? 1);
