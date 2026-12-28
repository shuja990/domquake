'use strict';
const { test, describe, before } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('child_process');
const path = require('path');
const { pathToFileURL } = require('url');
const { useBrowser } = require('./helpers.js');

const root = path.join(__dirname, '..');

describe('playground', () => {
  const { page, browser } = useBrowser();
  before(() => execFileSync(process.execPath, [path.join(root, 'playground/build.js')]));

  test('its locator reader agrees with Playwright, selector by selector', async () => {
    const p = await page('<p>x</p>');
    await p.addScriptTag({ path: path.join(root, 'playground/vendor/ivya.js') });
    await p.addScriptTag({ path: path.join(root, 'playground/locator.js') });
    const codes = [
      "getByRole('button')", "getByRole('button', { name: 'Save' })", "getByRole('button', { name: 'Save', exact: true })", "getByRole('heading', { level: 2 })",
      "getByRole('button', { name: /save|send/i })", "getByRole('checkbox', { checked: true })", "getByText('Hi')", "getByText('Hi', { exact: true })", "getByText(/h[i/]/)",
      "getByLabel('Email')", "getByPlaceholder('Name')", "getByAltText('Logo')", "getByTitle('Close')", "getByTestId('go')",
      "locator('.a > .b')", "locator('.a').nth(2)", "locator('.a').first()", "locator('.a').last()", "locator('li', { hasText: 'Ann' })",
      "locator('li').filter({ hasText: 'Ann' }).getByRole('button')", "locator('li').filter({ hasNotText: 'Ann' })", "locator('li').filter({ hasText: /^Ann$/ })",
      "locator('li').filter({ has: page.getByText('Ann') })", "locator('li').filter({ hasNot: page.locator('b') })", "getByRole('button').and(page.getByTitle('x'))",
      "getByRole('button').or(page.getByText('x'))", "getByText('it\\'s \"quoted\"')", "locator('xpath=//a[1]')",
    ];
    const mine = await p.evaluate((list) => list.map((c) => { try { return parseLocator(c); } catch (e) { return `ERROR ${e.message}`; } }), codes);
    const theirs = codes.map((c) => new Function('page', `return page.${c}`)(p)._selector);
    assert.deepEqual(mine, theirs);
    assert.equal(await p.evaluate(() => parseLocator('page.getByRole("button");')), 'internal:role=button');
    for (const bad of ["getByRole('button'", 'getByMagic("x")', "getByRole('a) ", '']) {
      assert.match(await p.evaluate((c) => { try { return parseLocator(c); } catch (e) { return `ERROR ${e.message}`; } }, bad), /^ERROR/);
    }
    await p.close();
  });

  test('pick, shake, add a locator, paste a page', async () => {
    const p = await browser().newPage({ reducedMotion: 'reduce' });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route(/fonts\.googleapis/, (r) => r.abort());
    await p.goto(pathToFileURL(path.join(root, 'site/index.html')).href);
    const lanes = p.locator('.lane');
    await lanes.first().waitFor();
    const good = lanes.filter({ hasText: 'getByTestId' });
    await good.getByText('Held through everything').waitFor();

    // One change at a time.
    await p.getByRole('button', { name: 'One more item' }).click();
    await lanes.filter({ hasText: "getByRole('button').nth(1)" }).getByText('next to "Assam"').waitFor();
    await p.frameLocator('#stage').getByText('Fresh entry 1').waitFor();
    await p.getByRole('button', { name: 'One more item' }).click();
    await p.frameLocator('#stage').getByText('Fresh entry 1').waitFor({ state: 'detached' });

    // All of them.
    await p.getByRole('button', { name: 'Shake', exact: true }).click();
    await good.getByText('Held through everything').waitFor();

    // Choose something else in the preview.
    await p.frameLocator('#stage').getByRole('link', { name: 'Sign In' }).click();
    await p.locator('#picked').getByText('Sign In').waitFor();
    await p.getByLabel('Test your own locator').fill("getByRole('link', { name: 'Teas' })");
    await p.getByRole('button', { name: 'Add', exact: true }).click();
    await lanes.getByText('not the element you picked').waitFor();

    await p.getByRole('button', { name: 'Paste HTML' }).click();
    await p.getByRole('textbox', { name: 'HTML' }).fill('<main><button onclick="parent.x=1">Mine</button><script>parent.y=1</script></main>');
    await p.getByRole('button', { name: 'Use this page' }).click();
    await p.locator('#picked').getByText('Mine').waitFor();
    await p.frameLocator('#stage').getByRole('button', { name: 'Mine' }).click();
    assert.deepEqual(await p.evaluate(() => [window.x, window.y]), [undefined, undefined]);
    assert.deepEqual(errors, []);
    await p.close();
  });
});
