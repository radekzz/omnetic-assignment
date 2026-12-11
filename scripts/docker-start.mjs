// Starts Docker Desktop when the Docker daemon is not running, then waits until it answers.
//
//   npm run docker:start     # only make sure Docker is running
//   npm run docker:compose   # the same, then `docker compose up`
//
// macOS and Windows start Docker Desktop; on Linux start the daemon yourself (e.g. systemctl).
import {spawn, spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {join} from 'node:path';

const TIMEOUT_MS = 180_000;
const dockerReady = () => spawnSync('docker', ['info'], {stdio: 'ignore'}).status === 0;

if (dockerReady()) {
  console.log('Docker is running.');
  process.exit(0);
}

if (process.platform === 'darwin') {
  spawnSync('open', ['-a', 'Docker'], {stdio: 'inherit'});
} else if (process.platform === 'win32') {
  const exe = join(
    process.env.ProgramFiles ?? 'C:\\Program Files',
    'Docker',
    'Docker',
    'Docker Desktop.exe'
  );
  if (!existsSync(exe)) {
    console.error(`Docker Desktop not found at ${exe}. Start it manually.`);
    process.exit(1);
  }
  spawn(exe, [], {detached: true, stdio: 'ignore'}).unref();
} else {
  console.error('The Docker daemon is not running. Start it (e.g. `sudo systemctl start docker`).');
  process.exit(1);
}

process.stdout.write('Starting Docker Desktop');
const deadline = Date.now() + TIMEOUT_MS;
while (!dockerReady()) {
  if (Date.now() > deadline) {
    console.error('\nDocker did not start within 3 minutes. Open Docker Desktop and check it.');
    process.exit(1);
  }
  process.stdout.write('.');
  await new Promise((resolve) => setTimeout(resolve, 2000));
}
console.log('\nDocker is running.');
