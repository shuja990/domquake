'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { useBrowser } = require('./helpers.js');

const SHOP = fs.readFileSync(path.join(__dirname, '../examples/shop.html'), 'utf8');
const ROWS = `<ul>${['Ann', 'Bob', 'Cy'].map((n, i) => `<li data-testid="row-${i}">${n}
  <label for="pick-${i}">Pick ${n}</label><input type="checkbox" id="pick-${i}"><button id="del-${i}">Delete</button></li>`).join('')}</ul>`;
const CASES = [
  // quake, html, locator, expected verdict
  ['restyle', '<button class="btn save">Save</button>', (p) => p.locator('.save'), 'lost'],
  ['restyle', '<button class="btn save">Save</button>', (p) => p.getByRole('button', { name: 'Save' }), 'ok'],
  ['restyle', '<button>Save</button>', (p) => p.locator('button'), 'skipped'],

  ['rebuild', '<button class="css-1x9f2k">Save</button>', (p) => p.locator('.css-1x9f2k'), 'lost'],
  ['rebuild', '<button class="css-1x9f2k save-button">Save</button>', (p) => p.locator('.save-button'), 'ok'],
  ['rebuild', '<button class="save-button" id="save">Save</button>', (p) => p.locator('#save'), 'skipped'],
  ['rebuild', '<label for=":r1:">Email</label><input id=":r1:">', (p) => p.getByLabel('Email'), 'ok'],
  ['rebuild', '<label for=":r1:">Email</label><input id=":r1:">', (p) => p.locator('[id=":r1:"]'), 'lost'],
  ['rebuild', '<h2 id="radix-41">Plan</h2><div role="region" aria-labelledby="radix-41">x</div>', (p) => p.getByRole('region', { name: 'Plan' }), 'ok'],

  ['wrap', '<form><button>Save</button></form>', (p) => p.locator('form > button'), 'lost'],
  ['wrap', '<form><button>Save</button></form>', (p) => p.locator('form button'), 'ok'],
  ['wrap', '<form><button>Save</button></form>', (p) => p.locator('form > *'), 'lost'],
  ['wrap', '<ul><li>One</li></ul>', (p) => p.locator('li'), 'skipped'],

  ['shell', '<main><button>Save</button></main>', (p) => p.locator('xpath=/html/body/main/button'), 'lost'],
  ['shell', '<main><button>Save</button></main>', (p) => p.locator('main > button'), 'ok'],

  ['retag', '<div class="box"><span class="total">9</span></div>', (p) => p.locator('span.total'), 'lost'],
  ['retag', '<div class="box"><span class="total">9</span></div>', (p) => p.locator('.total'), 'ok'],
  ['retag', '<div class="box"><span class="total">9</span></div>', (p) => p.locator('div'), 'lost'],

  ['banner', '<main><button>Save</button></main>', (p) => p.getByRole('button').first(), 'wrong'],
  ['banner', '<main><button>Save</button></main>', (p) => p.locator('button'), 'ambiguous'],
  ['widget', '<main><button>Save</button></main>', (p) => p.getByRole('button').last(), 'wrong'],
  ['widget', '<main><button>Save</button></main>', (p) => p.getByRole('button').first(), 'ok'],

  ['sibling', '<p><a href="/a">A</a><a href="/b">B</a></p>', (p) => p.locator('a').nth(1), 'wrong'],
  ['sibling', '<p><a href="/a">A</a><a href="/b">B</a></p>', (p) => p.locator('a[href="/b"]'), 'ok'],
  ['sibling', '<label for="e">Email</label><input id="e">', (p) => p.locator('label + input'), 'ok'],
  ['sibling', '<label><input type="checkbox"> Remember me</label>', (p) => p.getByLabel('Remember me'), 'ok'],
  ['sibling', '<label><input type="checkbox"> Remember me</label>', (p) => p.locator('input').first(), 'wrong'],
  ['sibling', '<button><span>Save</span></button>', (p) => p.getByRole('button', { name: 'Save', exact: true }).locator('span'), 'ok'],
  ['sibling', '<table><tr><td>1</td></tr></table>', (p) => p.locator('td'), 'skipped'],

  ['similar', '<button>Save</button>', (p) => p.getByRole('button', { name: 'Save' }), 'ambiguous'],
  ['similar', '<button>Save</button>', (p) => p.getByRole('button', { name: 'Save', exact: true }), 'ok'],
  ['similar', '<label><input type="checkbox"> News</label>', (p) => p.getByLabel('News', { exact: true }), 'ok'],
  ['similar', '<label for="e">Email</label><input id="e">', (p) => p.getByLabel('Email'), 'ambiguous'],
  ['similar', '<button><span>Save</span></button>', (p) => p.getByText('Save', { exact: true }), 'ok'],
  ['similar', '<button><svg></svg></button>', (p) => p.getByRole('button'), 'skipped'],

  ['reorder', '<ul><li>One</li><li>Two</li></ul>', (p) => p.locator('li').first(), 'wrong'],
  ['reorder', '<ul><li>One</li><li>Two</li></ul>', (p) => p.getByText('One'), 'ok'],
  ['reorder', '<table><tr><td>Ann</td><td><button>Edit</button></td></tr><tr><td>Bob</td><td><button>Edit</button></td></tr></table>',
    (p) => p.locator('tr').nth(1).getByRole('button'), 'wrong'],
  ['reorder', '<table><tr><td>Ann</td><td><button>Edit</button></td></tr><tr><td>Bob</td><td><button>Edit</button></td></tr></table>',
    (p) => p.getByRole('row', { name: 'Bob' }).getByRole('button'), 'ok'],

  // Only one row in the test data today: the classic trap.
  ['reused-row', ROWS, (p) => p.getByTestId('row-1').getByRole('button'), 'wrong'],
  ['reused-row', ROWS, (p) => p.getByTestId('row-2').getByRole('button'), 'wrong'],
  ['reused-row', ROWS, (p) => p.locator('#del-0'), 'wrong'],
  ['reused-row', ROWS, (p) => p.getByRole('listitem').filter({ hasText: 'Bob' }).getByRole('button'), 'ok'],
  ['reused-row', ROWS, (p) => p.getByLabel('Pick Bob'), 'ok'], // label and field are renumbered together
  ['reused-row', '<div>' + [40, 41, 42].map((n) => `<div role="row" aria-rowindex="${n}">Item ${n}</div>`).join('') + '</div>', (p) => p.locator('[aria-rowindex="41"]'), 'wrong'],
  ['reused-row', '<ul><li id="mw1Q">Ann</li><li id="mw2Q">Bob</li><li id="mw3Q">Cy</li></ul>', (p) => p.locator('#mw2Q'), 'skipped'], // machine made
  // These numbers belong to the data, so they move with it: that is the reorder quake.
  ['reused-row', '<ul><li id="user-17">Ann</li><li id="user-42">Bob</li><li id="user-43">Cy</li></ul>', (p) => p.locator('#user-42'), 'skipped'],
  ['reused-row', '<ul><li>Ann</li><li>Bob</li><li>Cy</li></ul>', (p) => p.getByText('Bob'), 'skipped'],

  ['new-item', '<ul><li>Ann <button>Delete</button></li></ul>', (p) => p.getByRole('button', { name: 'Delete' }), 'ambiguous'],
  ['new-item', '<ul><li>Ann <button>Delete</button></li></ul>', (p) => p.getByRole('listitem').filter({ hasText: 'Ann' }).getByRole('button'), 'ok'],
  ['new-item', '<ul><li>Ann</li><li>Bob</li></ul>', (p) => p.getByRole('listitem').first(), 'wrong'],
  ['new-item', '<table><tr><th>Name</th></tr><tr><td>Ann</td></tr></table>', (p) => p.locator('tr').nth(1), 'wrong'],
  ['new-item', '<table><tr><th>Name</th></tr><tr><td>Ann</td></tr></table>', (p) => p.locator('tr').nth(0), 'ok'],
  ['new-item', '<nav><ul><li><a href="/">Home</a></li></ul></nav>', (p) => p.getByRole('link'), 'skipped'],
  ['new-item', '<main><button>Save</button></main>', (p) => p.getByRole('button'), 'skipped'],

  ['hidden-copy', '<header><a href="/in">Sign in</a></header>', (p) => p.locator('header a'), 'ambiguous'],
  ['hidden-copy', '<header><a href="/in">Sign in</a></header>', (p) => p.locator('header a').first(), 'lost'],
  ['hidden-copy', '<header><a href="/in">Sign in</a></header>', (p) => p.getByRole('link', { name: 'Sign in' }), 'ok'],

  ['icon', '<button>Save</button>', (p) => p.locator('xpath=//button[text()="Save"]'), 'lost'],
  ['icon', '<button>Save</button>', (p) => p.getByText('Save'), 'ok'], // finds the inner span, a click still lands
  ['icon', '<button><svg></svg><span>Save</span></button>', (p) => p.getByRole('button'), 'skipped'],

  ['recase', '<button>Sign In</button>', (p) => p.getByRole('button', { name: 'Sign In' }), 'ok'],
  ['recase', '<button>Sign In</button>', (p) => p.getByRole('button', { name: 'Sign In', exact: true }), 'lost'],
  ['reword', '<button>Sign in</button>', (p) => p.getByRole('button', { name: 'Sign in' }), 'ok'],
  ['reword', '<label>Email <input></label>', (p) => p.getByLabel('Email'), 'ok'],
  ['reword', '<label>Email <input></label>', (p) => p.getByLabel('Email', { exact: true }), 'lost'],
  ['reword', '<button data-testid="go">Go</button>', (p) => p.getByTestId('go'), 'ok'],

  ['move-urls', '<a href="/login">Sign in</a>', (p) => p.locator('a[href="/login"]'), 'lost'],
  ['move-urls', '<a href="/login">Sign in</a>', (p) => p.locator('a[href$="/login"]'), 'ok'],
  ['move-urls', '<a href="#top">Up</a>', (p) => p.getByRole('link'), 'skipped'],

  ['translate', '<button data-testid="go">Go</button>', (p) => p.getByRole('button', { name: 'Go' }), 'lost'],
  ['translate', '<button data-testid="go">Go</button>', (p) => p.getByTestId('go'), 'ok'],
];

describe('each quake gives the right verdict', () => {
  const { verdict } = useBrowser();
  for (const [quake, html, pick, expected] of CASES) {
    test(`${quake}: ${String(pick).replace(/^\(p\) => p\./, '')} is ${expected}`, async () => {
      const r = await verdict(html, pick, quake);
      assert.equal(r.verdict, expected, JSON.stringify(r));
    });
  }
  test('every quake has at least one case', () => {
    const { quakeList } = require('../src/quakes.js');
    const covered = new Set(CASES.map((c) => c[0]));
    assert.deepEqual(quakeList().map((q) => q.id).filter((id) => !covered.has(id)), []);
  });
});

describe('putting the page back', () => {
  const { lab } = useBrowser();
  for (const [what, html] of [['the shop', SHOP], ['numbered rows', ROWS]]) test(`every quake on every element of ${what} can be undone exactly`, async () => {
    const l = await lab(html);
    const bad = await l.page.evaluate(() => {
      const dq = window.__domquake;
      const before = document.documentElement.outerHTML;
      const problems = [];
      for (const el of [...document.body.querySelectorAll('*')]) {
        for (const q of dq.list()) {
          dq.setTarget(el);
          const r = dq.apply(q.id);
          if (r.error) problems.push(`${q.id} on ${el.localName}: ${r.error}`);
          if (r.applied && document.documentElement.outerHTML === before) problems.push(`${q.id} on ${el.localName} claims a change but made none`);
          dq.undo();
          if (document.documentElement.outerHTML !== before) return [...problems, `${q.id} on ${el.localName} was not undone`];
          if (dq.target !== el) problems.push(`${q.id} lost track of the target`);
        }
      }
      return problems;
    });
    await l.close();
    assert.deepEqual(bad, []);
  });
});

describe('telling generated names from written ones', () => {
  const { lab } = useBrowser();
  test('looksGenerated', async () => {
    const l = await lab('<p>x</p>');
    const check = (list) => l.page.evaluate((names) => names.filter((n) => window.__domquake.looksGenerated(n)), list);
    const generated = ['css-1q2w3e', 'sc-bdVaJa', 'jsx-3421', ':r1:', ':R2ab:', 'radix-41', 'mui-1293', 'Button_root__x7Yz1', '_root_1x7yz_3', 'ember412',
      'a1b2c3d4', 'EPgSia_primary', 'wVBY_W_skipToContent', 'skipToContent_fXgn', 'react-select-2-input', '3f2504e0-4f89-11d3-9a0c-0305e82c3301', '_r_1a_'];
    const written = ['btn', 'btn-primary', 'col-md-6', 'mt-4', 'h1', 'header', 'nav-link', 'step2', 'form2', 'email', 'main-content', 'block__element',
      'block__element--active', 'text-gray-500', 'address1', 'site-header', 'w-1/2', 'md:flex', 'login_button', 'user-name', 'card__title', 'myForm_input', 'login_form', 'navBar_item', 'card_col2', 'oxd-input--active'];
    assert.deepEqual(await check(generated), generated);
    assert.deepEqual(await check(written), []);
    await l.close();
  });
});
