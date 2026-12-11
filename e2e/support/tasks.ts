import {expect, type Page} from '@playwright/test';

export const todoSection = (page: Page) => page.getByRole('region', {name: 'To-do', exact: true});
export const completedSection = (page: Page) =>
  page.getByRole('region', {name: 'Completed', exact: true});

/** Creates a task from the list through the "Add task" button and the /todos/new form. */
export async function createTaskViaUi(page: Page, title: string, description = '') {
  await page.getByRole('button', {name: 'Add task +'}).click();
  await expect(page).toHaveURL('/todos/new');
  await expect(page.getByRole('heading', {name: 'New task', level: 1})).toBeVisible();
  await page.getByLabel('Task name').fill(title);
  if (description) await page.getByLabel('Description').fill(description);
  await page.getByRole('button', {name: 'Create task →'}).click();
  await expect(page).toHaveURL('/todos');
  await expect(todoSection(page).getByRole('link', {name: title, exact: true})).toBeVisible();
}
