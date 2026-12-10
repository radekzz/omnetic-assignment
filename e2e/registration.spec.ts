import {randomUUID} from 'node:crypto';
import {expect, test} from '@playwright/test';

test('registers, restores the session and prevents duplicate accounts', async ({page, browser}) => {
  const username = `e2e-${randomUUID()}`;
  const password = 'example-password';
  await page.goto('/');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel(/^Password/).fill(password);
  await page.getByRole('button', {name: 'Register'}).click();
  await expect(page.getByRole('heading', {name: `Hello ${username}!`})).toBeVisible();
  await page.reload();
  await expect(page.getByText('There is no more task to do.')).toBeVisible();

  const anonymous = await browser.newContext();
  try {
    const secondPage = await anonymous.newPage();
    await secondPage.goto('/');
    await secondPage.getByLabel('Username').fill(username);
    await secondPage.getByLabel(/^Password/).fill(password);
    await secondPage.getByRole('button', {name: 'Register'}).click();
    await expect(secondPage.getByRole('alert')).toHaveText('This username is already taken.');
    const missingCsrf = await anonymous.request.post('/api/auth/register', {
      data: {username, password},
    });
    expect(missingCsrf.status()).toBe(403);
  } finally {
    await anonymous.close();
  }
});
