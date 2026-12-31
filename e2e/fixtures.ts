import { test as base, expect, type Page } from '@playwright/test';

/** Fails a test on any browser console error or uncaught page error. */
export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: async ({ page }, provide) => {
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(String(e)));
    await provide(errors);
    expect(errors, 'browser console errors').toEqual([]);
  },
});

export { expect };

export async function signIn(page: Page, email = 'demo@dogear.app', password = 'dogear-demo') {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/today$/);
}

/** The header nav on desktop, the bottom tab bar on phones. */
export async function goTo(page: Page, label: string) {
  const isMobile = (page.viewportSize()?.width ?? 1280) < 640;
  const nav = page.getByRole('navigation', { name: isMobile ? 'Sections' : 'Main' });
  await nav.getByRole('link', { name: label }).click();
}
