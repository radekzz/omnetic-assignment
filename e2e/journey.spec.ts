import {expect, test, type Page} from '@playwright/test';
import {
  helloHeading,
  loginHeading,
  registerViaUi,
  submitLogin,
  uniqueUsername,
} from './support/auth';
import {completedSection, createTaskViaUi, todoSection} from './support/tasks';

// Full browser journeys against the real API and PostgreSQL. They run in both the `desktop`
// and the `mobile` (Pixel 7, touch) projects, so every step uses clicks and URLs only.

const emptyState = (page: Page) => page.getByText('There is no more task to do.');
const taskActions = (page: Page) => page.getByRole('group', {name: 'Task actions'});
const taskIdPattern = /\/todos\/[0-9a-f-]{36}$/;

test('a user goes through the whole task lifecycle with working URLs and history', async ({
  page,
}) => {
  const username = uniqueUsername();
  const title = 'Plan the release';
  const keptTitle = 'Keep me for the deep link';

  // Register: the session starts on /todos with the empty state.
  await registerViaUi(page, username);
  await expect(page).toHaveURL('/todos');
  await expect(page.getByText('You are amazing!')).toBeVisible();
  await expect(emptyState(page)).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(0);

  // Create through /todos/new; the form replaces itself with the list after saving.
  await createTaskViaUi(page, title, 'Write the changelog.');
  await expect(emptyState(page)).toHaveCount(0);
  await createTaskViaUi(page, keptTitle);
  await expect(todoSection(page).getByRole('listitem')).toHaveCount(2);

  // Detail via click.
  await todoSection(page).getByRole('link', {name: title, exact: true}).click();
  await expect(page).toHaveURL(taskIdPattern);
  const detailPath = new URL(page.url()).pathname;
  const editPath = `${detailPath}/edit`;
  await expect(page.getByRole('heading', {name: title, level: 1})).toBeVisible();
  await expect(page.getByText('Write the changelog.')).toBeVisible();

  // History: back returns to the list, forward to the same detail.
  await page.goBack();
  await expect(page).toHaveURL('/todos');
  await expect(helloHeading(page, username)).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(detailPath);
  await expect(page.getByRole('heading', {name: title, level: 1})).toBeVisible();

  // Deep links survive a full reload, for the detail and for the editor.
  await page.reload();
  await expect(page.getByRole('heading', {name: title, level: 1})).toBeVisible();
  await expect(taskActions(page)).toBeVisible();
  await page.goto(editPath);
  await page.reload();
  await expect(page.getByLabel('Task name')).toHaveValue(title);
  await expect(page.getByLabel('Description')).toHaveValue('Write the changelog.');
  await expect(taskActions(page)).toHaveCount(0);

  // History between detail and editor: back leaves the editor, forward reopens it.
  await page.goBack();
  await expect(page).toHaveURL(detailPath);
  await expect(taskActions(page)).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(editPath);
  await expect(page.getByLabel('Task name')).toHaveValue(title);

  // Edit and save: the editor closes back onto the detail with the server's version.
  const renamed = 'Plan the big release';
  await page.getByLabel('Task name').fill(renamed);
  await page.getByLabel('Description').fill('Write and publish the changelog.');
  await page.getByRole('button', {name: 'Save changes →'}).click();
  await expect(page).toHaveURL(detailPath);
  await expect(page.getByRole('heading', {name: renamed, level: 1})).toBeVisible();
  await expect(page.getByText('Write and publish the changelog.')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', {name: renamed, level: 1})).toBeVisible();

  // Toggle completion in the list (checkbox) ...
  await page.getByRole('link', {name: 'Back to tasks'}).click();
  await expect(page).toHaveURL('/todos');
  const checkbox = page.getByRole('checkbox', {name: `Completed: ${renamed}`});
  await expect(checkbox).not.toBeChecked();
  await page.getByRole('listitem').filter({has: checkbox}).locator('[data-part="control"]').click();
  await expect(completedSection(page).getByRole('link', {name: renamed})).toBeVisible();
  await expect(checkbox).toBeChecked();
  // The toggle is optimistic; the checkbox is re-enabled once the server confirmed it.
  await expect(checkbox).toBeEnabled();
  await page.reload();
  await expect(completedSection(page).getByRole('link', {name: renamed})).toBeVisible();

  // ... and back to incomplete in the detail.
  await completedSection(page).getByRole('link', {name: renamed}).click();
  await expect(page).toHaveURL(detailPath);
  await taskActions(page)
    .getByRole('button', {name: `Mark as incomplete: ${renamed}`})
    .click();
  const markCompleted = taskActions(page).getByRole('button', {
    name: `Mark as completed: ${renamed}`,
  });
  await expect(markCompleted).toBeVisible();
  await expect(markCompleted).toBeEnabled();
  await page.reload();
  await expect(markCompleted).toBeVisible();

  // Delete from the detail after confirming the browser dialog.
  page.once('dialog', (dialog) => dialog.accept());
  await taskActions(page)
    .getByRole('button', {name: `Delete: ${renamed}`})
    .click();
  await expect(page).toHaveURL('/todos');
  await expect(page.getByRole('link', {name: renamed})).toHaveCount(0);
  await expect(todoSection(page).getByRole('listitem')).toHaveCount(1);
  await page.goto(detailPath);
  await expect(page.getByRole('alert')).toHaveText('Task not found.');

  // Remember the remaining task for the protected deep link below.
  await page.goto('/todos');
  await todoSection(page).getByRole('link', {name: keptTitle}).click();
  await expect(page).toHaveURL(taskIdPattern);
  const keptPath = new URL(page.url()).pathname;

  // Logout ends the session: the page and a reload stay on /login.
  await page.getByRole('button', {name: 'Log out'}).click();
  await expect(page).toHaveURL('/login');
  await expect(loginHeading(page)).toBeVisible();
  await page.reload();
  await expect(loginHeading(page)).toBeVisible();

  // A protected deep link while signed out goes to /login and returns there after login.
  await page.goto(`${keptPath}?from=mail`);
  await expect(page).toHaveURL('/login');
  await expect(page.getByRole('heading', {name: keptTitle})).toHaveCount(0);
  await submitLogin(page, username);
  await expect(page).toHaveURL(`${keptPath}?from=mail`);
  await expect(page.getByRole('heading', {name: keptTitle, level: 1})).toBeVisible();

  // /login while signed in redirects to the list.
  await page.goto('/login');
  await expect(page).toHaveURL('/todos');
  await expect(helloHeading(page, username)).toBeVisible();

  // Unknown URLs render the Not Found page, which links back to the list.
  await page.goto('/this/route/does-not-exist');
  await expect(page.getByRole('heading', {name: 'Page not found', level: 1})).toBeVisible();
  await page.getByRole('link', {name: 'Back to tasks →'}).click();
  await expect(page).toHaveURL('/todos');
  await expect(helloHeading(page, username)).toBeVisible();
});

test('a second account cannot see another user’s task in the UI', async ({
  page,
  browser,
  baseURL,
  viewport,
  userAgent,
  deviceScaleFactor,
  isMobile,
  hasTouch,
}) => {
  const owner = uniqueUsername();
  await registerViaUi(page, owner);
  await createTaskViaUi(page, 'Private to the owner', 'Secret description.');
  await todoSection(page).getByRole('link', {name: 'Private to the owner'}).click();
  await expect(page).toHaveURL(taskIdPattern);
  const detailPath = new URL(page.url()).pathname;

  // A fresh context has its own cookie jar, i.e. a separate browser session on the same device.
  const otherContext = await browser.newContext({
    baseURL,
    viewport,
    userAgent,
    deviceScaleFactor,
    isMobile,
    hasTouch,
  });
  try {
    const other = await otherContext.newPage();
    const intruder = uniqueUsername();
    await registerViaUi(other, intruder);
    await expect(emptyState(other)).toBeVisible();
    await expect(other.getByRole('listitem')).toHaveCount(0);
    await expect(other.getByText('Private to the owner')).toHaveCount(0);

    for (const path of [detailPath, `${detailPath}/edit`]) {
      await other.goto(path);
      await expect(other.getByRole('alert')).toHaveText('Task not found.');
      await expect(other.getByText('Private to the owner')).toHaveCount(0);
      await expect(other.getByText('Secret description.')).toHaveCount(0);
      await expect(other.getByLabel('Task name')).toHaveCount(0);
    }
  } finally {
    await otherContext.close();
  }

  // The owner still sees the task.
  await page.reload();
  await expect(page.getByRole('heading', {name: 'Private to the owner', level: 1})).toBeVisible();
});
