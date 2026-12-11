import {randomInt, randomUUID} from 'node:crypto';
import {expect, type Page} from '@playwright/test';

export const PASSWORD = 'example-password';

/**
 * A username that is unique across runs and parallel workers. The API accepts at most
 * 40 characters, so the prefix plus 36 UUID characters must stay within that.
 */
export function uniqueUsername(prefix = 'e2e') {
  const name = `${prefix}-${randomUUID()}`;
  if (name.length > 40) throw new Error(`Username prefix "${prefix}" is too long`);
  return name;
}

/**
 * A unique username whose rendered width does not depend on the random part: the suffix is a
 * random permutation of a fixed set of digits, so the sum of glyph advances is constant even in
 * fonts with proportional digits. Visual tests need this for a stable header layout.
 */
export function uniqueFixedWidthUsername(prefix: string, length = 40) {
  const digits = Array.from({length: length - prefix.length - 1}, (_, index) => String(index % 10));
  for (let index = digits.length - 1; index > 0; index--) {
    const other = randomInt(index + 1);
    [digits[index], digits[other]] = [digits[other], digits[index]];
  }
  return `${prefix}-${digits.join('')}`;
}

export const helloHeading = (page: Page, username: string) =>
  page.getByRole('heading', {name: `Hello ${username}!`, level: 1});

export const loginHeading = (page: Page) =>
  page.getByRole('heading', {name: 'It’s good to have you back!', level: 1});

/** Registers through the real form at /register and waits for the signed-in task list. */
export async function registerViaUi(page: Page, username: string, password = PASSWORD) {
  await page.goto('/register');
  await expect(page.getByRole('heading', {name: 'Create your account!'})).toBeVisible();
  await page.getByLabel('Username').fill(username);
  await page.getByLabel(/^Password/).fill(password);
  await page.getByRole('button', {name: 'Register →'}).click();
  await expect(helloHeading(page, username)).toBeVisible();
}

/** Fills and submits the login form that is already on screen. */
export async function submitLogin(page: Page, username: string, password = PASSWORD) {
  await expect(loginHeading(page)).toBeVisible();
  await page.getByLabel('Username').fill(username);
  await page.getByLabel(/^Password/).fill(password);
  await page.getByRole('button', {name: 'Log in →'}).click();
}
