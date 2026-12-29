'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { useBrowser } = require('./helpers.js');
const { shake, takeSnapshot, Lab } = require('../src/index.js');
const { chainToCode } = require('../src/lab.js');
const { callSite } = require('../src/record.js');

describe('the page copy', () => {
  const { page, lab, browser } = useBrowser();

  test('things hidden by CSS stay hidden, without the stylesheet', async () => {
    const l = await lab('<style>.m{display:none}.v{visibility:hidden}</style><div class="m"><button>Menu</button></div><div class="v"><button>Ghost</button></div><button>Real</button>');
    assert.equal(await l.page.getByRole('button').count(), 1);
    await l.close();
  });

  test('typed state is kept, secrets are not', async () => {
    const p = await page('<input type="checkbox" aria-label="Terms"><input type="password" value="hunter2"><input type="hidden" value="token123"><textarea></textarea>');
    await p.getByLabel('Terms').check();
    await p.locator('textarea').fill('private words');
    const snap = JSON.stringify(await p.evaluate(takeSnapshot));
    assert.doesNotMatch(snap, /hunter2|token123|private words/);
    const l = await Lab.open(browser());
    await l.load(JSON.parse(snap));
    assert.equal(await l.page.getByRole('checkbox', { checked: true }).count(), 1);
    await l.close();
    await p.close();
  });

  test('shadow DOM is copied and shaken', async () => {
    const p = await page('<my-card></my-card>');
    await p.evaluate(() => { document.querySelector('my-card').attachShadow({ mode: 'open' }).innerHTML = '<div><button class="b">Open</button></div>'; });
    const good = await shake(p.getByRole('button', { name: 'Open' }));
    assert.equal(good.status, 'shaken');
    assert.deepEqual(good.results.filter((q) => q.verdict !== 'ok' && q.verdict !== 'skipped').map((q) => q.id), ['similar']);
    const bad = await shake(p.locator('my-card div > .b'));
    assert.ok(bad.broken >= 2);
    await p.close();
  });

  test('a component button whose text comes through a slot', async () => {
    const p = await page('<ul><li>Jonas <my-b>Remove</my-b></li><li>Amara <my-b>Remove</my-b></li></ul><my-b>Save</my-b>');
    await p.evaluate(() => { for (const b of document.querySelectorAll('my-b')) b.attachShadow({ mode: 'open' }).innerHTML = '<button class="b"><slot></slot></button>'; });
    const save = await shake(p.getByRole('button', { name: 'Save' }), { quakes: ['reword', 'recase', 'similar', 'translate'] });
    assert.deepEqual(save.results.map((q) => q.verdict), ['ambiguous', 'ok', 'ok', 'lost']);
    // The new row must bring its own component button, or counting would look safe.
    const nth = await shake(p.locator('my-b button').nth(1));
    assert.equal(nth.results.find((q) => q.id === 'new-item').verdict, 'wrong');
    assert.equal(nth.better.code, "getByRole('listitem').filter({ hasText: 'Amara' }).getByRole('button', { name: 'Remove' })");
    await p.close();
  });

  test('two quakes can be stacked and are both undone', async () => {
    const l = await lab('<main><button class="css-1a2b3c">Go</button></main>');
    const run = (id, options) => l.page.evaluate(([i, o]) => window.__domquake.apply(i, o).applied, [id, options]);
    const html = () => l.page.evaluate(() => document.body.innerHTML);
    await l.page.evaluate(() => window.__domquake.setTarget(document.querySelector('button')));
    const before = await html();
    assert.ok(await run('rebuild'));
    const one = await html();
    assert.ok(await run('banner', { onTop: true }));
    const two = await html();
    assert.notEqual(two, one);
    // A second change that does not fit must leave the first one in place.
    assert.equal(await run('new-item', { onTop: true }), false);
    assert.equal(await html(), two);
    await l.page.evaluate(() => window.__domquake.undo());
    assert.equal(await html(), before);
    await l.close();
  });

  test('slotted elements survive an extra wrapper', async () => {
    const p = await page('<my-bar><button slot="end">Go</button></my-bar>');
    await p.evaluate(() => { document.querySelector('my-bar').attachShadow({ mode: 'open' }).innerHTML = '<div><slot name="end"></slot></div>'; });
    const r = await shake(p.getByRole('button', { name: 'Go' }), { quakes: ['wrap', 'sibling'] });
    assert.deepEqual(r.results.map((q) => q.verdict), ['ok', 'ok']);
    await p.close();
  });

  test('scripts in the page never run in the lab', async () => {
    const l = await lab('<img src="x" onerror="document.title=\'ran\'"><button>Go</button>');
    await l.page.waitForTimeout(100);
    assert.notEqual(await l.page.title(), 'ran');
    await l.close();
  });

  test('the live page is not changed', async () => {
    const p = await page('<main><button class="css-1a2b3c">Go</button></main>');
    const before = await p.content();
    await shake(p.locator('.css-1a2b3c'));
    assert.equal(await p.content(), before);
    await p.close();
  });
});

describe('results and suggestions', () => {
  const { page } = useBrowser();

  test('a fragile locator gets a stronger one, which really works', async () => {
    const p = await page('<form><div><label for="e">Email</label><input id="e" name="email"></div><div><button class="css-9x8y7z">Send</button></div></form>');
    const r = await shake(p.locator('form > div:nth-child(2) > button'));
    assert.ok(r.percent < 80);
    assert.equal(r.better.code, "getByRole('button', { name: 'Send' })");
    assert.ok(r.better.survived > r.survived);
    assert.equal(await eval(`p.${r.better.code}`).count(), 1);
    await p.close();
  });

  test('inside a list, the suggestion names the row', async () => {
    const p = await page('<ul><li><b>Ann</b> <button>Edit</button></li><li><b>Bob</b> <button>Edit</button></li></ul>');
    const r = await shake(p.getByRole('button', { name: 'Edit' }).nth(1));
    assert.ok(r.wrong > 0);
    assert.equal(r.better.code, "getByRole('listitem').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Edit' })");
    await p.close();
  });

  test('a row with plain text is named by that text', async () => {
    const p = await page('<ul><li>Milk <button>Done</button></li></ul>');
    const button = await shake(p.getByRole('button', { name: 'Done' }));
    assert.equal(button.better.code, "getByRole('listitem').filter({ hasText: 'Milk' }).getByRole('button', { name: 'Done' })");
    const row = await shake(p.locator('ul > li:nth-child(1)'));
    assert.equal(row.better.code, "getByRole('listitem').filter({ hasText: 'Milk' })");
    await p.close();
  });

  test('a solid locator gets no suggestion', async () => {
    const p = await page('<main><button data-testid="send">Send</button></main>');
    const r = await shake(p.getByTestId('send'));
    assert.equal(r.percent, 100);
    assert.equal(r.better, undefined);
    await p.close();
  });

  test('a good role locator is not nagged about similar names', async () => {
    const p = await page('<main><button data-testid="send">Send</button></main>');
    const r = await shake(p.getByRole('button', { name: 'Send' }));
    assert.equal(r.broken, 1);
    assert.equal(r.better, undefined);
    await p.close();
  });

  test('locators that match nothing or many are skipped with a reason', async () => {
    const p = await page('<i>a</i><i>b</i>');
    assert.match((await shake(p.locator('b'))).reason, /finds nothing/);
    assert.match((await shake(p.locator('i'))).reason, /matches 2/);
    assert.match((await shake(p.locator('i[['))).reason, /could not read/);
    await p.close();
  });

  test('a custom test id attribute works', async () => {
    const p = await page('<div data-pw="total">9</div><div>9</div>');
    const r = await shake(p.locator('div').first(), { testIdAttribute: 'data-pw' });
    assert.equal(r.better.code, "getByTestId('total')");
    await p.close();
  });

  test('the line of code is the first one that belongs to the user', () => {
    const stack = ['Error', '    at Locator._expect (/app/node_modules/domquake/src/record.js:9:9)',
      '    at AsyncLocalStorage.run (node:internal/async_local_storage/async_hooks:91:14)', '    at node:internal/process/task_queues:95:5',
      '    at async file:///app/tests/my%20shop.spec.ts:12:3'].join('\n');
    assert.deepEqual(callSite(stack), { file: '/app/tests/my shop.spec.ts', line: 12, column: 3 });
    assert.deepEqual(callSite('Error\n    at Shop.buy (/app/shop.ts:4:5)'), { file: '/app/shop.ts', line: 4, column: 5 });
  });

  test('quotes in names are escaped in suggested code', () => {
    assert.equal(chainToCode([['getByRole', 'button', { name: "Don't \\ stop" }]]), "getByRole('button', { name: 'Don\\'t \\\\ stop' })");
  });
});
