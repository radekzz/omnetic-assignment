import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {expect, test, type Locator, type Page} from '@playwright/test';
import {createTodo, completeTodo} from './support/api';
import {registerViaUi, uniqueUsername} from './support/auth';

// Compares computed styles of the real app with the design prototype (prototype/index.html,
// opened from disk) at the same viewport. Computed values do not depend on the OS font stack,
// so this runs on every platform without pixel baselines.
//
// Every observed difference is listed in a `Known` map with the exact app value, so it is
// documented instead of asserted as false parity, and any further drift still fails:
// - `equivalent`: a different computed value that renders identically;
// - `reported`: a real visual difference with no evidence (git log, e2e assertions, ADRs) that
//   it is intentional. It is reported to the lead; app styles are not changed from a test.

const prototypeUrl = pathToFileURL(path.resolve(__dirname, '../prototype/index.html')).href;

type Styles = Record<string, string>;
type Known = Record<string, {app: string; kind: 'equivalent' | 'reported'; why: string}>;

// The back buttons are 28px squares; 50% and 9999px both draw a full circle.
const ROUND: Known = {
  'border-top-left-radius': {app: '9999px', kind: 'equivalent', why: 'full circle either way'},
};

const BUTTON = [
  'background-color',
  'color',
  'border-radius',
  'font-size',
  'font-weight',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'height',
  'font-family',
];
const CARD = [
  'background-color',
  'border-radius',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'box-shadow',
];
const HEADING = ['font-size', 'font-weight', 'color', 'font-family'];

test.describe('prototype parity', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(
      testInfo.project.name !== 'desktop',
      'Parity is measured once, at the Desktop Chrome viewport.'
    );
  });

  /** Computed styles of an element; `height` is the rendered border-box height. */
  async function stylesOf(locator: Locator, props: string[]): Promise<Styles> {
    await expect(locator).toBeVisible();
    return locator.evaluate((element, names) => {
      const computed = getComputedStyle(element);
      const values: Record<string, string> = {};
      for (const name of names) {
        values[name] =
          name === 'height'
            ? `${Math.round(element.getBoundingClientRect().height)}px`
            : computed.getPropertyValue(name);
      }
      return values;
    }, props);
  }

  /** Styles of the closest ancestor (or self) whose computed `property` equals `value`. */
  async function ancestorStyles(
    locator: Locator,
    match: {property: string; value: string},
    props: string[]
  ): Promise<Styles> {
    await expect(locator).toBeVisible();
    const styles = await locator.evaluate(
      (element, {match: wanted, names}) => {
        let current: Element | null = element;
        while (
          current &&
          getComputedStyle(current).getPropertyValue(wanted.property) !== wanted.value
        )
          current = current.parentElement;
        if (!current) return null;
        const computed = getComputedStyle(current);
        const values: Record<string, string> = {};
        for (const name of names) {
          values[name] =
            name === 'width'
              ? `${Math.round(current.getBoundingClientRect().width)}px`
              : computed.getPropertyValue(name);
        }
        return values;
      },
      {match, names: props}
    );
    expect(styles, `no ancestor with ${match.property}: ${match.value}`).not.toBeNull();
    return styles!;
  }

  const cardOf = (heading: Locator) =>
    ancestorStyles(heading, {property: 'border-top-left-radius', value: '16px'}, CARD);

  const differences: string[] = [];

  /** Soft-asserts that every property matches the prototype or its documented deviation. */
  function expectParity(element: string, prototype: Styles, app: Styles, known: Known = {}) {
    for (const property of Object.keys(prototype)) {
      const deviation = known[property];
      if (prototype[property] !== app[property]) {
        differences.push(
          `${element} ${property}: prototype=${prototype[property]} app=${app[property]}` +
            (deviation ? ` (${deviation.kind}: ${deviation.why})` : ' (UNEXPECTED)')
        );
      }
      if (deviation) {
        expect
          .soft(app[property], `${element} ${property} (${deviation.kind})`)
          .toBe(deviation.app);
      } else {
        expect.soft(app[property], `${element} ${property}`).toBe(prototype[property]);
      }
    }
  }

  test.afterEach(async ({}, testInfo) => {
    if (differences.length) {
      await testInfo.attach('prototype-differences', {
        body: differences.join('\n'),
        contentType: 'text/plain',
      });
      console.log(`Prototype differences:\n  ${differences.join('\n  ')}`);
      differences.length = 0;
    }
  });

  async function openPrototype(page: Page, hash: string) {
    const prototype = await page.context().newPage();
    await prototype.goto(`${prototypeUrl}#/login`);
    if (hash !== '#/login' && hash !== '#/register') {
      // The prototype accepts any credentials; its state lives only in memory.
      await prototype.locator('#u').fill('anette');
      await prototype.locator('#p').fill('anything');
      await prototype.locator('#login button[type="submit"]').click();
      await expect(prototype.getByRole('heading', {name: 'Hello Anette!'})).toBeVisible();
    }
    await prototype.evaluate((target) => (location.hash = target), hash);
    return prototype;
  }

  test('login and register screens', async ({page}) => {
    for (const mode of ['login', 'register'] as const) {
      const prototype = await openPrototype(page, `#/${mode}`);
      await page.goto(`/${mode}`);
      const switchName = mode === 'login' ? 'Register' : 'Log in';
      const submitName = mode === 'login' ? 'Log in →' : 'Register →';
      const pH1 = prototype.locator('h1');
      const aH1 = page.getByRole('heading', {level: 1});

      expectParity(
        `${mode} page background`,
        await stylesOf(prototype.locator('body'), ['background-color', 'color']),
        await stylesOf(page.locator('main'), ['background-color', 'color'])
      );
      expectParity(`${mode} card`, await cardOf(pH1), await cardOf(aH1));
      expectParity(`${mode} h1`, await stylesOf(pH1, HEADING), await stylesOf(aH1, HEADING));
      expectParity(
        `${mode} primary button`,
        await stylesOf(prototype.locator('.btn.primary'), BUTTON),
        await stylesOf(page.getByRole('button', {name: submitName}), BUTTON)
      );
      // The prototype draws the field border on a wrapper (.inp) around a borderless input.
      expectParity(
        `${mode} input border`,
        await stylesOf(prototype.locator('#f-u .inp'), [
          'border-top-color',
          'border-top-width',
          'border-top-left-radius',
          'height',
        ]),
        await stylesOf(page.getByLabel('Username'), [
          'border-top-color',
          'border-top-width',
          'border-top-left-radius',
          'height',
        ])
      );
      expectParity(
        `${mode} input text`,
        await stylesOf(prototype.locator('#u'), ['font-size', 'color', 'font-family']),
        await stylesOf(page.getByLabel('Username'), ['font-size', 'color', 'font-family'])
      );
      expectParity(
        `${mode} field label`,
        await stylesOf(prototype.locator('label[for="u"]'), ['font-size', 'font-weight']),
        await stylesOf(page.locator('label').filter({hasText: 'Username'}), [
          'font-size',
          'font-weight',
        ])
      );
      expectParity(
        `${mode} switch link`,
        await stylesOf(prototype.locator('.sub a'), ['color', 'font-size', 'font-weight']),
        await stylesOf(page.getByRole('button', {name: switchName, exact: true}), [
          'color',
          'font-size',
          'font-weight',
        ])
      );
      expectParity(
        `${mode} switch sentence`,
        await stylesOf(prototype.locator('.sub'), ['color', 'font-size', 'text-align']),
        await stylesOf(
          page
            .locator('p')
            .filter({has: page.getByRole('button', {name: switchName, exact: true})}),
          ['color', 'font-size', 'text-align']
        )
      );
      expectParity(
        `${mode} auth column`,
        await ancestorStyles(pH1, {property: 'max-width', value: '440px'}, ['max-width', 'width']),
        await ancestorStyles(aH1, {property: 'max-width', value: '440px'}, ['max-width', 'width'])
      );
      await prototype.close();
    }
  });

  test('task list, new task form and detail', async ({page}) => {
    const username = uniqueUsername();
    await registerViaUi(page, username);
    const open = await createTodo(page.request, {
      title: 'Meeting with the contributors',
      description: 'Lorem ipsum dolor sit amet.',
    });
    const done = await createTodo(page.request, {title: 'Lunch with Eddie'});
    await completeTodo(page.request, done.id);
    await page.reload();

    // List
    const prototype = await openPrototype(page, '#/app');
    const pH1 = prototype.locator('h1');
    const aH1 = page.getByRole('heading', {level: 1});
    await expect(page.getByRole('region', {name: 'Completed'})).toBeVisible();
    expectParity(
      'list page background',
      await stylesOf(prototype.locator('body'), ['background-color']),
      await stylesOf(page.locator('main'), ['background-color'])
    );
    expectParity('list card', await cardOf(pH1), await cardOf(aH1));
    expectParity('list h1', await stylesOf(pH1, HEADING), await stylesOf(aH1, HEADING));
    expectParity(
      'list content column',
      await ancestorStyles(pH1, {property: 'max-width', value: '760px'}, ['max-width', 'width']),
      await ancestorStyles(aH1, {property: 'max-width', value: '760px'}, ['max-width', 'width'])
    );
    expectParity(
      'list card width',
      await ancestorStyles(pH1, {property: 'border-top-left-radius', value: '16px'}, ['width']),
      await ancestorStyles(aH1, {property: 'border-top-left-radius', value: '16px'}, ['width'])
    );
    expectParity(
      'list date',
      await stylesOf(prototype.locator('.date'), ['font-size', 'color']),
      await stylesOf(aH1.locator('xpath=following-sibling::p[1]'), ['font-size', 'color'])
    );
    expectParity(
      'list Add task button',
      await stylesOf(prototype.locator('.btn.primary'), BUTTON),
      await stylesOf(page.getByRole('button', {name: 'Add task +'}), BUTTON)
    );
    const H2 = [
      'font-size',
      'font-weight',
      'padding-bottom',
      'border-bottom-width',
      'border-bottom-style',
      'border-bottom-color',
    ];
    expectParity(
      'list To-do heading',
      await stylesOf(prototype.locator('h2', {hasText: 'To-do'}), H2),
      await stylesOf(page.getByRole('heading', {name: 'To-do', level: 2}), H2)
    );
    const KEY = ['font-size', 'font-weight', 'color', 'font-family'];
    expectParity(
      'list task key',
      await stylesOf(prototype.locator('.key', {hasText: 'ZEN00001'}), KEY),
      await stylesOf(page.getByText(open.key, {exact: true}), KEY)
    );
    expectParity(
      'list task title',
      await stylesOf(prototype.locator('.item:not(.done) .title').first(), [
        'font-size',
        'font-weight',
        'color',
      ]),
      await stylesOf(page.getByRole('link', {name: open.title}), [
        'font-size',
        'font-weight',
        'color',
      ])
    );
    expectParity(
      'list completed title',
      await stylesOf(prototype.locator('.done .title').first(), ['color']),
      await stylesOf(page.getByRole('link', {name: done.title}), ['color'])
    );
    expectParity(
      'list description',
      await stylesOf(prototype.locator('.desc').first(), ['font-size', 'color']),
      await stylesOf(page.getByText('Lorem ipsum dolor sit amet.'), ['font-size', 'color'])
    );
    expectParity(
      'list header user name',
      await stylesOf(prototype.locator('.user'), ['font-size', 'font-weight']),
      await stylesOf(page.getByText(username, {exact: true}), ['font-size', 'font-weight'])
    );

    // New task form
    await prototype.evaluate(() => (location.hash = '#/new'));
    await page.getByRole('button', {name: 'Add task +'}).click();
    await expect(page.getByRole('heading', {name: 'New task'})).toBeVisible();
    expectParity('new card', await cardOf(pH1), await cardOf(aH1));
    expectParity('new h1', await stylesOf(pH1, HEADING), await stylesOf(aH1, HEADING));
    expectParity(
      'new primary button',
      await stylesOf(prototype.locator('.btn.primary'), BUTTON),
      await stylesOf(page.getByRole('button', {name: 'Create task →'}), BUTTON)
    );
    expectParity(
      'new ghost button',
      await stylesOf(prototype.locator('.btn.ghost'), BUTTON),
      await stylesOf(page.getByRole('button', {name: 'Cancel'}), BUTTON)
    );
    const BACK = ['background-color', 'border-top-left-radius', 'height', 'font-size'];
    expectParity(
      'new back button',
      await stylesOf(prototype.locator('.back'), BACK),
      await stylesOf(page.getByRole('button', {name: 'Back', exact: true}), BACK),
      ROUND
    );
    const FIELD = ['border-top-color', 'border-top-left-radius', 'height'];
    expectParity(
      'new title input',
      await stylesOf(prototype.locator('#f-name .inp'), FIELD),
      await stylesOf(page.getByLabel('Task name'), FIELD)
    );
    expectParity(
      'new description textarea',
      await stylesOf(prototype.locator('#f-desc .inp'), FIELD),
      await stylesOf(page.getByLabel('Description'), FIELD)
    );

    // Detail
    await page.getByRole('button', {name: 'Cancel'}).click();
    await page.getByRole('link', {name: open.title}).click();
    await expect(page.getByRole('heading', {name: open.title})).toBeVisible();
    await prototype.evaluate(() => (location.hash = '#/detail/ZEN00001'));
    await expect(prototype.locator('h1')).toHaveText('Meeting with the contributors');
    expectParity('detail card', await cardOf(pH1), await cardOf(aH1));
    expectParity('detail h1', await stylesOf(pH1, HEADING), await stylesOf(aH1, HEADING));
    expectParity(
      'detail key',
      await stylesOf(prototype.locator('.key'), KEY),
      await stylesOf(page.getByText(open.key, {exact: true}), KEY)
    );
    expectParity(
      'detail description',
      await stylesOf(prototype.locator('.full'), ['font-size', 'color']),
      await stylesOf(page.getByText('Lorem ipsum dolor sit amet.'), ['font-size', 'color'])
    );
    expectParity(
      'detail Edit button',
      await stylesOf(prototype.locator('.btn.primary'), BUTTON),
      await stylesOf(page.getByRole('button', {name: 'Edit →'}), BUTTON)
    );
    expectParity(
      'detail Delete button',
      await stylesOf(prototype.locator('.btn.del'), BUTTON),
      await stylesOf(page.getByRole('button', {name: `Delete: ${open.title}`}), BUTTON)
    );
    expectParity(
      'detail completion toggle',
      await stylesOf(prototype.locator('.tog'), ['font-size', 'font-weight', 'color']),
      await stylesOf(page.getByRole('button', {name: `Mark as completed: ${open.title}`}), [
        'font-size',
        'font-weight',
        'color',
      ])
    );
    expectParity(
      'detail back button',
      await stylesOf(prototype.locator('.back'), BACK),
      await stylesOf(page.getByRole('link', {name: 'Back to tasks'}), BACK),
      ROUND
    );
    await prototype.close();
  });
});
