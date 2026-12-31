import { expect, goTo, signIn, test } from './fixtures';

test('the demo reader logs a session, browses the library and reorders the queue', async ({
  page,
  consoleErrors,
}) => {
  await signIn(page);
  const card = page.getByRole('region', { name: 'Middlemarch' });
  await expect(card.getByText(/p\. \d+ of 880/)).toBeVisible();
  await card.getByRole('button', { name: 'I read' }).click();
  await card.getByLabel('pages read').fill('5');
  await card.getByRole('button', { name: 'Log' }).click();
  await expect(card.getByText('Logged 5 pages')).toBeVisible();

  await goTo(page, 'Library');
  await page.getByRole('link', { name: 'Up next' }).click();
  await expect(page).toHaveURL(/status=WANT_TO_READ/);
  await expect(page.getByText('Your queue, in the order you plan to read it.')).toBeVisible();
  const first = page.getByRole('listitem').first();
  const firstTitle = (await first.getByRole('link').textContent())!;
  const second = page.getByRole('listitem').nth(1);
  const secondTitle = (await second.getByRole('link').textContent())!;
  await page.getByRole('button', { name: `Move ${secondTitle} up` }).click();
  await expect(page.getByRole('listitem').first().getByRole('link')).toHaveText(secondTitle);
  await page.reload();
  await expect(page.getByRole('listitem').first().getByRole('link')).toHaveText(secondTitle);
  await page.getByRole('button', { name: `Move ${firstTitle} up` }).click();
  await expect(page.getByRole('listitem').first().getByRole('link')).toHaveText(firstTitle);

  await page.getByRole('link', { name: 'All', exact: true }).click();
  await expect(page).toHaveURL(/\/library$/);
  await page.getByLabel('Search title or author').fill('brontë');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByRole('link', { name: /Jane Eyre/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Wuthering Heights/ })).toBeVisible();
  await page.getByRole('link', { name: /Jane Eyre/ }).click();
  await expect(page.getByRole('heading', { name: 'Jane Eyre' })).toBeVisible();

  await goTo(page, 'Stats');
  const lastYear = String(new Date().getFullYear() - 1);
  await page.getByRole('link', { name: lastYear, exact: true }).click();
  await expect(page.getByRole('heading', { name: `${lastYear} in reading` })).toBeVisible();
  await expect(page.getByRole('list', { name: /Books finished per month/ })).toBeVisible();
  expect(consoleErrors).toEqual([]);
});
