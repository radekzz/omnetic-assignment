#!/usr/bin/env node
// Worker–tester loop: a programmatic version of the AGENTS.md slice workflow.
//
//   worker   = Claude Code with the zentask-implementer profile (may edit files)
//   tester   = this script runs the check commands itself, so pass/fail is never an agent's claim
//   reviewer = Claude Code with the read-only zentask-reviewer profile, judging the diff + results
//
// The loop repeats until every check passes and the reviewer approves, or until
// --max-iterations (default 3 = initial attempt + the two fix cycles AGENTS.md allows), then
// exits non-zero so a human decides. It never commits, pushes, or resets anything.
//
//   node scripts/agent-loop.mjs --task specs/changes/example.md
//   node scripts/agent-loop.mjs --task task.md --checks "npm run lint" --checks "npm test"
//   node scripts/agent-loop.mjs --task task.md --dry-run   # run the checks, skip the agents
//   node scripts/agent-loop.mjs --task task.md --reviewer-model opus   # stronger review for risky work
//
// Models: the worker uses the client's default model unless --worker-model is given. The
// reviewer defaults to the cheaper `sonnet`, because it judges a given diff rather than designing
// a change; pass --reviewer-model opus for authentication, CSRF, ownership or transaction work.
//
// Logs go to .agent-loop/<run>/ (ignored by Git): prompts, agent output, check logs, summary.json.
import {spawnSync} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {parseArgs} from 'node:util';

const DEFAULT_CHECKS = [
  'npm run lint',
  'npm run format:check',
  'npm run typecheck',
  'npm test -- --ci',
];

const {values: args} = parseArgs({
  options: {
    task: {type: 'string'},
    checks: {type: 'string', multiple: true},
    'max-iterations': {type: 'string', default: '3'},
    'worker-model': {type: 'string'},
    'reviewer-model': {type: 'string', default: 'sonnet'},
    'dry-run': {type: 'boolean', default: false},
  },
});
if (!args.task) {
  console.error(
    'Usage: node scripts/agent-loop.mjs --task <file> [--checks "<cmd>"]... [--max-iterations <n>]' +
      ' [--worker-model <model>] [--reviewer-model <model>] [--dry-run]'
  );
  process.exit(2);
}

const task = readFileSync(args.task, 'utf8');
const checks = args.checks?.length ? args.checks : DEFAULT_CHECKS;
const maxIterations = Number(args['max-iterations']);
if (!Number.isInteger(maxIterations) || maxIterations < 1) {
  console.error('--max-iterations must be a whole number of at least 1.');
  process.exit(2);
}
const runDir = join('.agent-loop', new Date().toISOString().replace(/[:.]/g, '-'));
mkdirSync(runDir, {recursive: true});

function sh(command) {
  const result = spawnSync(command, {shell: true, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024});
  return {status: result.status ?? 1, output: `${result.stdout ?? ''}${result.stderr ?? ''}`};
}

/**
 * Runs one Claude Code profile non-interactively. Returns {ok, text}; ok is false when the client
 * reports an error, so the loop can stop instead of treating the
 * error message as the agent's answer.
 */
function runAgent(profile, prompt, allowedTools, logFile, model) {
  writeFileSync(`${logFile}.prompt.md`, prompt);
  if (args['dry-run']) return {ok: true, text: `(dry run: ${profile} not started)`};
  const cli = ['-p', '--agent', profile, '--no-session-persistence', '--output-format', 'json'];
  cli.push('--permission-mode', profile === 'zentask-implementer' ? 'acceptEdits' : 'default');
  cli.push('--allowedTools', allowedTools.join(','));
  if (model) cli.push('--model', model);
  // On Windows an npm-installed CLI is claude.cmd, which only a shell can start; quote each
  // argument for cmd.exe there. Elsewhere the CLI runs directly.
  const windows = process.platform === 'win32';
  const result = spawnSync(
    windows ? ['claude', ...cli.map((arg) => `"${arg}"`)].join(' ') : 'claude',
    windows ? [] : cli,
    {
      shell: windows,
      input: prompt,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    }
  );
  writeFileSync(`${logFile}.json`, result.stdout || result.stderr || '');
  try {
    const output = JSON.parse(result.stdout);
    return {ok: result.status === 0 && !output.is_error, text: output.result ?? ''};
  } catch {
    const text = (result.stderr || result.stdout || '').slice(0, 2000);
    return {ok: false, text: `exit ${result.status}: ${text}`};
  }
}

/** Ends the run when an agent call itself failed; nothing after it can be trusted. */
function stopOnAgentFailure(iteration, role, call) {
  if (call.ok) return false;
  console.log(`${role} failed: ${call.text.split('\n')[0]}`);
  summary.iterations.push({iteration, failedRole: role, error: call.text.slice(0, 2000)});
  summary.outcome = `escalate: the ${role} call failed`;
  return true;
}

const tail = (text, lines = 60) => text.trim().split('\n').slice(-lines).join('\n');
const summary = {
  task: args.task,
  checks,
  maxIterations,
  workerModel: args['worker-model'] ?? 'client default',
  reviewerModel: args['reviewer-model'],
  dryRun: args['dry-run'],
  iterations: [],
};
const baseRevision = sh('git rev-parse HEAD').output.trim();
let feedback = '';

for (let iteration = 1; iteration <= maxIterations; iteration += 1) {
  const dir = join(runDir, `iteration-${iteration}`);
  mkdirSync(dir, {recursive: true});
  console.log(`--- Iteration ${iteration}: worker`);

  const workerPrompt = [
    `Implement this task in the current repository (base revision ${baseRevision}).`,
    'Follow AGENTS.md and the referenced specs. Do not commit, push, or run destructive commands.',
    'Finish with a short list of changed files and the checks you ran.',
    `\n## Task\n\n${task}`,
    feedback && `\n## Findings from the previous iteration (fix these)\n\n${feedback}`,
  ]
    .filter(Boolean)
    .join('\n');
  const worker = runAgent(
    'zentask-implementer',
    workerPrompt,
    [
      'Read',
      'Glob',
      'Grep',
      'Edit',
      'Write',
      'Bash(npm run:*)',
      'Bash(npm test:*)',
      'Bash(npx eslint:*)',
      'Bash(npx prettier:*)',
      'Bash(npx tsc:*)',
      'Bash(npx jest:*)',
      'Bash(npx playwright test:*)',
      'Bash(git diff:*)',
      'Bash(git status:*)',
    ],
    join(dir, 'worker'),
    args['worker-model']
  );
  if (stopOnAgentFailure(iteration, 'worker', worker)) break;

  console.log(`--- Iteration ${iteration}: tester (${checks.length} checks)`);
  const results = checks.map((command) => {
    const {status, output} = sh(command);
    console.log(`${status === 0 ? 'PASS' : 'FAIL'} ${command}`);
    return {command, status, output: tail(output)};
  });
  writeFileSync(join(dir, 'checks.json'), JSON.stringify(results, null, 2));
  const failing = results.filter((result) => result.status !== 0);

  console.log(`--- Iteration ${iteration}: reviewer`);
  const untracked = sh('git ls-files --others --exclude-standard').output.trim();
  // New files are part of the change: include their content, not just their names.
  // -z keeps names with non-ASCII characters or quotes unescaped.
  const newFiles = sh('git ls-files -z --others --exclude-standard')
    .output.split('\0')
    .filter(Boolean)
    // No shell: the file name goes to git as one argument on every OS (Git for Windows also
    // understands /dev/null here).
    .map(
      (file) =>
        spawnSync('git', ['diff', '--no-index', '--', '/dev/null', file], {
          encoding: 'utf8',
          maxBuffer: 64 * 1024 * 1024,
        }).stdout
    );
  const fullDiff = [sh('git diff HEAD').output, ...newFiles].join('\n');
  const diffLimit = 200_000;
  const diff =
    fullDiff.length > diffLimit
      ? `${fullDiff.slice(0, diffLimit)}\n(diff truncated: ${fullDiff.length - diffLimit} characters omitted; read the changed files directly)`
      : fullDiff;
  const reviewPrompt = [
    'Review this uncommitted change independently against the task and AGENTS.md.',
    'Work from the diff below. Open other files only when the diff lacks the context to judge a change.',
    'Report findings as BLOCKER/MAJOR/MINOR/NIT with file:line and a fix.',
    'End with exactly one line: `VERDICT: approve` or `VERDICT: request-changes`.',
    'Request changes for any failing check or any BLOCKER/MAJOR finding.',
    `\n## Task\n\n${task}`,
    `\n## Check results (run by the loop, not by an agent)\n\n${results.map((r) => `- ${r.status === 0 ? 'PASS' : 'FAIL'} \`${r.command}\``).join('\n')}`,
    `\n## Untracked files\n\n${untracked || '(none)'}`,
    `\n## Diff (tracked changes and new files)\n\n\`\`\`diff\n${diff}\n\`\`\``,
  ].join('\n');
  const reviewCall = runAgent(
    'zentask-reviewer',
    reviewPrompt,
    ['Read', 'Glob', 'Grep'],
    join(dir, 'review'),
    args['reviewer-model']
  );
  if (stopOnAgentFailure(iteration, 'reviewer', reviewCall)) break;
  const review = reviewCall.text;
  writeFileSync(join(dir, 'review.md'), review);
  // Only the last non-empty line counts, so a verdict quoted inside the review is ignored.
  const lastLine = review.trim().split('\n').pop() ?? '';
  const verdict = /^`?VERDICT:\s*approve`?\s*$/i.test(lastLine.trim())
    ? 'approve'
    : 'request-changes';
  console.log(`Reviewer verdict: ${args['dry-run'] ? 'skipped (dry run)' : verdict}`);

  summary.iterations.push({
    iteration,
    workerReport: worker.text.slice(0, 4000),
    checks: results.map(({command, status}) => ({command, status})),
    verdict: args['dry-run'] ? 'skipped' : verdict,
  });

  const done = failing.length === 0 && (args['dry-run'] || verdict === 'approve');
  if (done) {
    summary.outcome = args['dry-run'] ? 'checks-passed (agents skipped)' : 'approved';
    break;
  }
  if (args['dry-run']) {
    summary.outcome = 'checks-failed (agents skipped)';
    break;
  }
  feedback = [
    ...failing.map((r) => `### Failing check: \`${r.command}\`\n\n\`\`\`\n${r.output}\n\`\`\``),
    `### Reviewer\n\n${review}`,
  ].join('\n\n');
}

summary.outcome ??= 'escalate: not approved within the iteration limit';
summary.finalStatus = sh('git status --short').output.trim();
writeFileSync(join(runDir, 'summary.json'), JSON.stringify(summary, null, 2));
console.log(`\nOutcome: ${summary.outcome}\nLogs: ${runDir}`);
process.exit(
  summary.outcome.startsWith('approved') || summary.outcome.startsWith('checks-passed') ? 0 : 1
);
