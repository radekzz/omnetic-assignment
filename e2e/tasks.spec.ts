import {randomUUID} from 'node:crypto';
import {expect, test, type APIRequestContext} from '@playwright/test';

async function csrf(request: APIRequestContext) {
  const response = await request.get('/api/auth/csrf');
  expect(response.ok()).toBe(true);
  return {'X-CSRF-Token': (await response.json()).token};
}

test('creates and persists tasks with isolated, sequential keys', async ({page, browser}) => {
  const username = `e2e-${randomUUID()}`;
  const password = 'example-password';
  await page.goto('/');
  await page.getByRole('button', {name: 'Register', exact: true}).click();
  await page.getByLabel('Username').fill(username);
  await page.getByLabel(/^Password/).fill(password);
  await page.getByRole('button', {name: 'Register'}).click();
  const desktopViewport = page.viewportSize()!;
  await page.setViewportSize({width: 320, height: 800});
  const fitsViewport = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
    );
  await expect(page.getByRole('heading', {name: `Hello ${username}!`})).toBeVisible();
  await expect.poll(fitsViewport).toBe(true);
  const emptyIllustration = page.locator('img[alt=""]');
  await expect(emptyIllustration).toBeVisible();
  await expect
    .poll(() => emptyIllustration.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  await page.getByRole('button', {name: 'Add task'}).click();
  await expect(page.getByRole('heading', {name: 'New task', level: 1})).toBeVisible();
  await page.getByRole('button', {name: 'Back', exact: true}).click();
  await expect(page.getByRole('heading', {name: `Hello ${username}!`})).toBeVisible();
  await page.getByRole('button', {name: 'Add task'}).click();
  const cancel = await page.getByRole('button', {name: 'Cancel', exact: true}).boundingBox();
  const create = await page.getByRole('button', {name: 'Create task'}).boundingBox();
  expect(create?.y).toBeLessThan(cancel!.y);
  expect(create?.width).toBe(cancel?.width);
  await page.getByLabel('Task name').fill('Review the assignment');
  await page.getByLabel('Description').fill('Check the first task.');
  await page.getByRole('button', {name: 'Create task'}).click();
  await expect(page.getByText('ZEN00001')).toBeVisible();
  await expect(emptyIllustration).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Review the assignment')).toBeVisible();
  await page.getByRole('link', {name: 'Review the assignment'}).click();
  const detailPath = new URL(page.url()).pathname;
  const taskApi = detailPath.replace('/todos/', '/api/todos/');
  expect(detailPath).toMatch(/^\/todos\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', {name: 'Review the assignment'})).toBeVisible();
  await expect(page.getByText('Check the first task.')).toBeVisible();
  const detailActions = page.getByRole('group', {name: 'Task actions'});
  await expect(detailActions.getByRole('button')).toHaveCount(3);
  await expect(detailActions.getByRole('button', {name: 'Edit →', exact: true})).toBeVisible();
  const pendingCompletion = detailActions.getByRole('button', {name: /^Mark as completed:/});
  await pendingCompletion.hover();
  await expect(pendingCompletion).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(pendingCompletion.locator('[aria-hidden="true"]')).toHaveCSS(
    'background-color',
    'rgb(255, 255, 255)'
  );
  const deleteAction = detailActions.getByRole('button', {name: /^Delete:/});
  await expect(deleteAction).toHaveCSS('background-color', 'rgb(241, 242, 246)');
  await expect(deleteAction).toHaveCSS('color', 'rgb(183, 28, 28)');
  await expect.poll(fitsViewport).toBe(true);
  await page.setViewportSize(desktopViewport);
  await page.reload();
  await expect(page.getByRole('heading', {name: 'Review the assignment'})).toBeVisible();
  await page.getByRole('link', {name: 'Back to tasks'}).click();
  const quickActions = (title: string) =>
    page.getByRole('button', {name: `Quick actions: ${title}`});
  await quickActions('Review the assignment').press('Enter');
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).not.toBeVisible();
  await expect(quickActions('Review the assignment')).toBeFocused();
  await quickActions('Review the assignment').click();
  await page.getByRole('menuitem', {name: 'Edit'}).click();
  await expect(page).toHaveURL(`${detailPath}/edit`);
  await expect(page.getByRole('heading', {name: 'Review the assignment', level: 1})).toBeVisible();
  await expect(page.getByText('ZEN00001')).toBeVisible();
  await page.getByLabel('Task name').fill('Discard this');
  await page.getByRole('button', {name: 'Discard changes'}).click();
  await expect(page).toHaveURL(detailPath);
  await expect(page.getByRole('heading', {name: 'Review the assignment'})).toBeVisible();
  await detailActions.getByRole('button', {name: /^Edit/}).click();
  await page.getByLabel('Task name').fill('Review the updated assignment');
  await page.getByLabel('Description').fill('Updated description.');
  await page.getByRole('button', {name: 'Save changes'}).click();
  await expect(page.getByRole('heading', {name: 'Review the updated assignment'})).toBeVisible();
  expect(
    (
      await page.request.patch(taskApi, {
        data: {title: 'Blocked'},
      })
    ).status()
  ).toBe(403);
  await page.reload();
  await expect(page.getByText('Updated description.')).toBeVisible();
  await expect(page.getByText('ZEN00001')).toBeVisible();
  await page.getByRole('link', {name: 'Back to tasks'}).click();
  await expect(page.getByRole('link', {name: 'Review the updated assignment'})).toBeVisible();
  await quickActions('Review the updated assignment').click();
  await page.getByRole('menuitem', {name: 'Complete', exact: true}).click();
  const completed = page.getByRole('region', {name: 'Completed', exact: true});
  await expect(completed.getByRole('link', {name: 'Review the updated assignment'})).toBeVisible();
  // The move is optimistic; wait for the server to confirm before reloading the page.
  await expect(quickActions('Review the updated assignment')).toBeEnabled();
  await page.reload();
  await completed.getByRole('link', {name: 'Review the updated assignment'}).click();
  await page.mouse.move(0, 0);
  const completedAction = page.getByRole('button', {
    name: 'Mark as incomplete: Review the updated assignment',
  });
  await completedAction.hover();
  await expect(completedAction).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(completedAction.locator('[aria-hidden="true"]')).toHaveCSS(
    'background-color',
    'rgb(15, 98, 254)'
  );
  await expect(completedAction.locator('[aria-hidden="true"] > span')).toHaveCSS(
    'mask-image',
    /data:image\/svg\+xml|icon-check\.svg/
  );
  await completedAction.click();
  await expect(
    page.getByRole('button', {name: 'Mark as completed: Review the updated assignment'})
  ).toBeVisible();
  await page.getByRole('link', {name: 'Back to tasks'}).click();
  await expect(
    page
      .getByRole('region', {name: 'To-do'})
      .getByRole('link', {name: 'Review the updated assignment'})
  ).toBeVisible();

  const checkbox = page.getByRole('checkbox', {name: 'Completed: Review the updated assignment'});
  const taskRow = page.getByRole('listitem').filter({has: checkbox});
  const checkboxControl = taskRow.locator('[data-part="control"]');
  await expect(page.getByRole('heading', {name: 'To-do', exact: true})).toHaveCSS(
    'font-size',
    '14px'
  );
  await expect(checkboxControl).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await checkbox.press('Space');
  await expect(completed.getByRole('link', {name: 'Review the updated assignment'})).toBeVisible();
  await expect(checkbox).toBeChecked();
  await expect(completed.getByRole('heading', {name: 'Completed', exact: true})).toHaveCSS(
    'font-size',
    '14px'
  );
  await expect(checkboxControl).toHaveCSS('background-color', 'rgb(15, 98, 254)');
  // The toggle is optimistic; the checkbox stays disabled until the server confirms.
  await expect(checkbox).toBeEnabled();
  await checkbox.press('Space');
  await expect(
    page
      .getByRole('region', {name: 'To-do'})
      .getByRole('link', {name: 'Review the updated assignment'})
  ).toBeVisible();

  const headers = await csrf(page.request);
  const invalidCompletion = await page.request.patch(taskApi, {
    headers,
    data: {completed: 'false'},
  });
  expect(invalidCompletion.status()).toBe(422);
  const results = await Promise.all(
    ['Parallel A', 'Parallel B'].map((title) =>
      page.request.post('/api/todos', {headers, data: {title}})
    )
  );
  expect(results.map((response) => response.status())).toEqual([201, 201]);
  const keys = await Promise.all(results.map(async (response) => (await response.json()).key));
  expect(keys.sort()).toEqual(['ZEN00002', 'ZEN00003']);
  expect((await page.request.delete(taskApi)).status()).toBe(403);

  const other = await browser.newContext();
  try {
    expect((await other.request.get('/api/todos')).status()).toBe(401);
    const registration = await other.request.post('/api/auth/register', {
      headers: await csrf(other.request),
      data: {username: `e2e-${randomUUID()}`, password},
    });
    expect(registration.status()).toBe(201);
    expect(await (await other.request.get('/api/todos')).json()).toEqual([]);
    const otherPage = await other.newPage();
    await otherPage.goto(detailPath);
    await expect(otherPage.getByRole('alert')).toHaveText('Task not found.');
    const foreignEdit = await other.request.patch(taskApi, {
      headers: await csrf(other.request),
      data: {completed: true},
    });
    expect(foreignEdit.status()).toBe(404);
    expect(
      (await other.request.delete(taskApi, {headers: await csrf(other.request)})).status()
    ).toBe(404);
    expect((await other.request.get('/api/todos/invalid-id')).status()).toBe(404);
    expect((await other.request.post('/api/todos', {data: {title: 'Blocked'}})).status()).toBe(403);
    const first = await other.request.post('/api/todos', {
      headers: await csrf(other.request),
      data: {title: 'Another account'},
    });
    expect(first.status()).toBe(201);
    expect((await first.json()).key).toBe('ZEN00001');
  } finally {
    await other.close();
  }

  await page.reload();
  const newest = page.getByRole('listitem').filter({hasText: 'ZEN00003'});
  await expect(newest).toBeVisible();
  await newest.getByRole('button', {name: /^Quick actions:/}).click();
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('menuitem', {name: 'Delete'}).click();
  await expect(newest).toBeVisible();
  await newest.getByRole('button', {name: /^Quick actions:/}).click();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('menuitem', {name: 'Delete'}).click();
  await expect(newest).toHaveCount(0);

  const next = await page.request.post('/api/todos', {headers, data: {title: 'After deletion'}});
  expect(next.status()).toBe(201);
  expect((await next.json()).key).toBe('ZEN00004');

  await page.getByRole('link', {name: 'Review the updated assignment'}).click();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', {name: 'Delete: Review the updated assignment'}).click();
  await expect(page).toHaveURL('/todos');
  await expect(page.getByRole('link', {name: 'Review the updated assignment'})).toHaveCount(0);
  expect((await page.request.get(taskApi)).status()).toBe(404);
});
