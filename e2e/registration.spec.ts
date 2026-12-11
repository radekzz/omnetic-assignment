import {randomUUID} from 'node:crypto';
import {expect, test} from '@playwright/test';

test('registers, restores the session and prevents duplicate accounts', async ({
  page,
  browser,
  hasTouch,
}) => {
  const username = `e2e-${randomUUID()}`;
  const password = 'example-password';
  await page.goto('/');
  await page.getByRole('button', {name: 'Register', exact: true}).click();
  await page.getByLabel('Username').fill(username);
  const passwordInput = page.getByLabel(/^Password/);
  await passwordInput.fill(password);
  await expect(passwordInput).toHaveAttribute('type', 'password');
  await page.getByRole('button', {name: 'Show password'}).click();
  await expect(passwordInput).toHaveAttribute('type', 'text');
  await page.getByRole('button', {name: 'Hide password'}).click();
  await expect(passwordInput).toHaveAttribute('type', 'password');
  await page.getByRole('button', {name: 'Register'}).click();
  await expect(page.getByRole('heading', {name: `Hello ${username}!`})).toBeVisible();
  await page.reload();
  await expect(page.getByText('There is no more task to do.')).toBeVisible();

  const anonymous = await browser.newContext();
  try {
    const secondPage = await anonymous.newPage();
    await secondPage.goto('/');
    await secondPage.getByRole('button', {name: 'Register', exact: true}).click();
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

  const blockedLogout = await page.request.post('/api/auth/logout');
  expect(blockedLogout.status()).toBe(403);
  const logout = page.getByRole('button', {name: 'Log out'});
  await expect(logout).toBeVisible();
  await expect(logout).toHaveCSS('border-radius', '16px');
  // Touch devices (the `mobile` project) have no hover state, so only check it with a mouse.
  if (!hasTouch) {
    await logout.hover();
    await expect(logout).toHaveCSS('background-color', 'rgb(230, 232, 239)');
  }
  await logout.click();
  await expect(page.getByRole('heading', {name: 'It’s good to have you back!'})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', {name: 'It’s good to have you back!'})).toBeVisible();
  await page.getByLabel('Username').fill(username);
  await page.getByLabel(/^Password/).fill('wrong-password');
  await page.getByRole('button', {name: 'Log in'}).click();
  await expect(page.getByRole('alert')).toHaveText('Invalid username or password.');
  await page.getByLabel(/^Password/).fill(password);
  await page.getByRole('button', {name: 'Log in'}).click();
  await expect(page.getByRole('heading', {name: `Hello ${username}!`})).toBeVisible();
});
