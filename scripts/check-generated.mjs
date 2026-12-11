// Regenerates the API client and fails when src/api/generated differs from the committed version.
import {execFileSync} from 'node:child_process';

const dir = 'src/api/generated';
execFileSync(process.execPath, ['scripts/generate-api.mjs'], {stdio: 'inherit'});
const status = execFileSync('git', ['status', '--porcelain', '--untracked-files=all', '--', dir], {
  encoding: 'utf8',
});
if (status.trim()) {
  console.error(`Generated API client is out of date or uncommitted:\n${status}`);
  execFileSync('git', ['--no-pager', 'diff', '--', dir], {stdio: 'inherit'});
  console.error('Run `npm run api:generate` and commit the result.');
  process.exit(1);
}
console.log('Generated API client is up to date.');
