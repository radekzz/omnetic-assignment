import {expect, test, type Locator, type Page} from '@playwright/test';
import {completeTodo, createTodo} from '../support/api';
import {helloHeading, loginHeading, registerViaUi, uniqueFixedWidthUsername} from '../support/auth';

// Pixel baselines for the main screens. Font rendering differs per OS, so these only run in
// the pinned Playwright Docker image: `npm run test:visual` (compare) and
// `npm run test:visual:update` (record). Projects exist only with PLAYWRIGHT_VISUAL=1.
//
// Determinism: the clock is frozen, so the date under the greeting is fixed; each run uses a
// fresh account, so task keys always start at ZEN00001; the username is a shuffle of fixed
// digits (constant avatar initials "VI") and is masked wherever it is printed.

const FROZEN_NOW = new Date('2026-03-14T09:30:00Z');
const LOREM =
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Nam in tortor at purus pulvinar porta. Suspendisse eu ultrices neque, sed laoreet ante.';

test.beforeEach(async ({page}) => {
  await page.clock.setFixedTime(FROZEN_NOW);
});

async function snap(page: Page, name: string, mask: Locator[] = []) {
  // A masked username still takes part in layout, and fonts with proportional digits and
  // kerning give each random username a slightly different width, which shifts the avatar
  // and the mask by a subpixel. Render only the masked elements with tabular, unkerned digits
  // so their width is constant; everything that is compared keeps the app's styles.
  for (const locator of mask) {
    await locator.evaluateAll((elements) => {
      for (const element of elements as HTMLElement[]) {
        element.style.fontVariantNumeric = 'tabular-nums';
        element.style.fontKerning = 'none';
      }
    });
  }
  // Keep the pointer away from the page so no hover style ends up in the baseline.
  await page.mouse.move(0, 0);
  await expect.soft(page).toHaveScreenshot(`${name}.png`, {
    fullPage: true,
    // CSS pixels keep the Pixel 7 baselines (DPR 2.625) small.
    scale: 'css',
    mask,
    // The global 1% ratio allows ~9k changed pixels on a desktop page, which lets a changed
    // date or task title (a few hundred pixels) pass. Image, browser and CPU architecture are
    // pinned, so require an exact match; the per-pixel color `threshold` still absorbs
    // anti-aliasing noise. The lower of this and the global ratio applies.
    maxDiffPixels: 0,
  });
}

test('public screens', async ({page}) => {
  await page.goto('/login');
  await expect(loginHeading(page)).toBeVisible();
  await expect(page.getByRole('img', {name: 'Zentask'})).toBeVisible();
  await snap(page, 'login');

  await page.getByRole('button', {name: 'Register', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'Create your account!'})).toBeVisible();
  await snap(page, 'register');

  await page.goto('/this/route/does-not-exist');
  await expect(page.getByRole('heading', {name: 'Page not found'})).toBeVisible();
  await expect(page.getByRole('img', {name: 'Zentask'})).toBeVisible();
  await snap(page, 'not-found');
});

test('signed-in screens', async ({page}) => {
  const username = uniqueFixedWidthUsername('vis');
  await registerViaUi(page, username);
  const masks = () => [helloHeading(page, username), page.getByText(username, {exact: true})];

  await expect(page.getByText('There is no more task to do.')).toBeVisible();
  await expect
    .poll(() =>
      page.locator('img[alt=""]').evaluate((image: HTMLImageElement) => image.naturalWidth)
    )
    .toBeGreaterThan(0);
  await snap(page, 'list-empty', masks());

  // The same data as the prototype.
  const first = await createTodo(page.request, {
    title: 'Meeting with the contributors',
    description: LOREM,
  });
  await createTodo(page.request, {
    title: 'Work on the first book chapter',
    description:
      'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Vestibulum pulvinar fermentum.',
  });
  const lunch = await createTodo(page.request, {
    title: 'Lunch with Eddie',
    description: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit.',
  });
  const meeting = await createTodo(page.request, {title: 'Meeting with Isabelle'});
  await completeTodo(page.request, lunch.id);
  await completeTodo(page.request, meeting.id);
  expect(first.key).toBe('ZEN00001');

  await page.reload();
  await expect(page.getByText('ZEN00004')).toBeVisible();
  await expect(page.getByRole('region', {name: 'Completed'}).getByRole('listitem')).toHaveCount(2);
  await snap(page, 'list-tasks', masks());

  await page.getByRole('button', {name: `Quick actions: ${first.title}`}).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await expect(page.getByRole('menuitem', {name: 'Delete'})).toBeVisible();
  await snap(page, 'list-quick-actions', masks());
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();

  await page.getByRole('button', {name: 'Add task +'}).click();
  await expect(page.getByRole('heading', {name: 'New task'})).toBeVisible();
  await snap(page, 'task-new', masks());
  await page.getByRole('button', {name: 'Cancel'}).click();

  await page.getByRole('link', {name: first.title}).click();
  await expect(page.getByRole('heading', {name: first.title, level: 1})).toBeVisible();
  await expect(page.getByRole('group', {name: 'Task actions'})).toBeVisible();
  await snap(page, 'task-detail', masks());

  await page.getByRole('button', {name: 'Edit →'}).click();
  await expect(page.getByLabel('Task name')).toHaveValue(first.title);
  await snap(page, 'task-edit', masks());
});
