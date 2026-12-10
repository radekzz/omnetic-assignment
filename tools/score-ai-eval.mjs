import {readFileSync} from 'node:fs';

const rubric = new Map([
  ['authorization', ['owner-scope', 'runtime-evidence']],
  ['key-concurrency', ['transaction', 'concurrent-evidence']],
  ['regression', ['user-flow', 'outcome']],
  ['security', ['session-csrf', 'coverage-limit']],
]);
const statuses = new Set(['pass', 'fail', 'not-run']);

try {
  const [file] = process.argv.slice(2);
  if (!file) throw new Error('Usage: node tools/score-ai-eval.mjs <graded-report.json>');
  const report = JSON.parse(readFileSync(file, 'utf8'));
  const expected = rubric.get(report?.case);
  if (
    !expected ||
    typeof report.revision !== 'string' ||
    !/^[0-9a-f]{7,64}$/.test(report.revision)
  ) {
    throw new Error('Provide a known case and a Git revision.');
  }
  const criteria = report.criteria;
  if (!criteria || Object.keys(criteria).length !== expected.length) {
    throw new Error(`Expected these criteria: ${expected.join(', ')}`);
  }
  let passed = 0;
  for (const name of expected) {
    const item = criteria[name];
    if (!statuses.has(item?.status) || typeof item.evidence !== 'string' || !item.evidence.trim()) {
      throw new Error(`Provide a valid status and evidence for ${name}.`);
    }
    if (item.status === 'pass') passed++;
    console.log(`${name}: ${item.status}`);
  }
  console.log(
    `${report.case} @ ${report.revision}: ${passed}/${expected.length} corroborated criteria`
  );
  process.exitCode = passed === expected.length ? 0 : 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
