import path from 'node:path';
// `eslint` ships no type declarations and this guard adds no dependency (`@types/eslint`), so the
// slice of its Node API used here is typed locally, below.
// @ts-expect-error -- untyped JS module
import {ESLint as UntypedESLint} from 'eslint';

/**
 * AUTH-8: `npm run lint` forbids `localStorage`, `sessionStorage` and `document.cookie` in
 * application code under `src/`, and no file violates those rules - so lint would stay green if
 * someone deleted or narrowed them. This suite lints the forbidden forms through ESLint's Node API
 * with the repository's own `.eslintrc.json`: each of the three rule blocks is needed by at least
 * one probe, every probe pins the rule that must report it, and the test-file exemption is pinned
 * too, so a rule change cannot start covering test code instead of application code.
 */

type LintResult = {messages: {ruleId: string | null; severity: number; message: string}[]};
type Options = {cwd: string; useEslintrc: boolean; overrideConfigFile: string};
const ESLint = UntypedESLint as new (options: Options) => {
  lintText(code: string, options: {filePath: string}): Promise<LintResult[]>;
};

const probes = {
  'the localStorage global': ["localStorage.getItem('x');", 'no-restricted-globals'],
  'a sessionStorage member access': ['window.sessionStorage.length;', 'no-restricted-properties'],
  'document.cookie': ['document.cookie;', 'no-restricted-properties'],
  'a destructured cookie': ['const {cookie} = document;', 'no-restricted-syntax'],
  "a bare 'localStorage' literal": ["'localStorage';", 'no-restricted-syntax'],
};

const root = path.resolve(__dirname, '../..');
// `useEslintrc` stays on, so this resolves the config the way `eslint -c ./.eslintrc.json .` does.
const config = path.join(root, '.eslintrc.json');
const eslint = new ESLint({cwd: root, useEslintrc: true, overrideConfigFile: config});

/** The AUTH-8 errors ESLint reports for `code` when it is linted as `filePath`. */
const auth8Errors = async (code: string, filePath: string) => {
  const [result] = await eslint.lintText(code, {filePath});
  return result.messages
    .filter((message) => message.severity === 2 && message.message.includes('AUTH-8'))
    .map((message) => `${message.ruleId}: ${message.message}`);
};

describe('the AUTH-8 web storage lint rules', () => {
  test.each(Object.entries(probes))(
    '%s is a lint error in application code',
    async (_name, [code, rule]) => {
      expect(await auth8Errors(code, 'src/probe.ts')).toEqual(
        expect.arrayContaining([expect.stringContaining(`${rule}: `)])
      );
    }
  );

  test('the same code is allowed in a test file', async () => {
    for (const [code] of Object.values(probes)) {
      expect(await auth8Errors(code, 'src/probe.test.ts')).toEqual([]);
    }
  });
});
