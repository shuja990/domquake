import { test, expect } from '@playwright/test';
import path from 'path';
import { pathToFileURL } from 'url';
import { ShopPage } from './shop.page';

const shop = pathToFileURL(path.join(__dirname, '../../../../examples/shop.html')).href;

test.beforeEach(async ({ page }) => { await page.goto(shop); });

test('buy the second tea', async ({ page }) => {
  await page.locator('.card').nth(1).getByRole('button').click();
  await expect(page.getByRole('heading', { name: 'Darjeeling' })).toBeVisible();
  await expect(page.locator('.card')).toHaveCount(3);
});

test('join the newsletter', async ({ page }) => {
  await page.route('**/subscribe*', (r) => r.fulfill({ body: 'ok' }));
  await new ShopPage(page).subscribe('ann@example.com');
});

test('old style page calls', async ({ page }) => {
  await page.click('text=Sign In', { trial: true });
  await page.hover('header > nav > a:nth-child(1)');
});
