import { expect, goTo, test } from './fixtures';

test('a new reader adds a book, logs progress, finishes it and sets a goal', async ({
  page,
  consoleErrors,
}) => {
  const email = `reader-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.test`;
  await page.goto('/');
  await page.getByRole('link', { name: 'Start your reading log' }).click();
  await page.getByLabel('Name').fill('Robin');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('correct-horse-battery');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Hello, Robin' })).toBeVisible();
  await expect(page.getByText('Nothing on the go')).toBeVisible();

  // Add a book being read now.
  await page.getByRole('link', { name: 'Add a book' }).first().click();
  await page.getByLabel('Title').fill('The Remains of the Day');
  await page.getByLabel('Author').fill('Kazuo Ishiguro');
  await page.getByLabel('Pages').fill('258');
  await page.getByText('Reading now').click();
  await page.getByRole('button', { name: 'Add book' }).click();
  await expect(page).toHaveURL(/\/today$/);

  const card = page.getByRole('region', { name: 'The Remains of the Day' });
  await card.getByLabel('Current page').fill('60');
  await card.getByRole('button', { name: 'Log' }).click();
  await expect(card.getByText('Logged 60 pages')).toBeVisible();
  await expect(card.getByText('p. 60 of 258 · 23%')).toBeVisible();
  await expect(card.getByText(/you’ll finish/)).toBeVisible();

  // Log the rest and finish from the prompt.
  await card.getByRole('button', { name: 'I read' }).click();
  await card.getByLabel('pages read').fill('198');
  await card.getByRole('button', { name: 'Log' }).click();
  await expect(card.getByText(/You reached the end/)).toBeVisible();
  await card.getByRole('button', { name: 'Mark as finished' }).click();
  await expect(page.getByText('Nothing on the go')).toBeVisible();

  // Rate it from the book page.
  await goTo(page, 'Library');
  await page.getByRole('link', { name: /The Remains of the Day/ }).click();
  await expect(page.getByText('Finished', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Read again' })).toBeVisible();

  // Set a goal.
  await goTo(page, 'Goals');
  await page.getByLabel('Books', { exact: true }).fill('12');
  await page.getByRole('button', { name: /Set \d{4} goal/ }).click();
  await expect(page.getByText('/ 12 books')).toBeVisible();

  await goTo(page, 'Stats');
  await expect(page.getByText('1 book finished')).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test('protected pages send visitors to sign in', async ({ page }) => {
  await page.goto('/library');
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/books/00000000-0000-0000-0000-000000000000');
  await expect(page).toHaveURL(/\/login$/);
});
