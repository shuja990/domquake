'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.join(__dirname, '..');
const cli = path.join(root, 'bin/domquake.js');
const pw = path.join(root, 'node_modules/@playwright/test/cli.js');
const project = path.join(__dirname, 'fixtures/project');
const run = (args, env = {}) => new Promise((resolve) => {
  const clean = { ...process.env, NO_COLOR: '1', ...env };
  delete clean.FORCE_COLOR;
  delete clean.NODE_TEST_CONTEXT;
  execFile(process.execPath, args, { cwd: root, env: clean }, (error, stdout, stderr) => resolve({ code: error ? error.code : 0, out: stdout + stderr }));
});

describe('a real Playwright project', { concurrency: false }, () => {
  test('without DOMQUAKE nothing changes', async () => {
    const r = await run([pw, 'test', '-c', project]);
    assert.equal(r.code, 0, r.out);
    assert.doesNotMatch(r.out, /domquake/);
  });

  test('with DOMQUAKE every locator is shaken and reported', async () => {
    const report = path.join(project, 'domquake-report');
    fs.rmSync(report, { recursive: true, force: true });
    const r = await run([pw, 'test', '-c', project], { DOMQUAKE: '1' });
    assert.equal(r.code, 0, r.out);
    const { results, summary } = JSON.parse(fs.readFileSync(path.join(report, 'results.json'), 'utf8'));
    const by = Object.fromEntries(results.map((x) => [x.code, x]));
    // An action, a page object, an assertion and an old style page.click are all seen.
    assert.ok(by["locator('.card').nth(1).getByRole('button')"].wrong > 0);
    assert.match(by["locator('.newsletter button')"].site.file, /shop\.page\.ts$/);
    assert.equal(by["getByRole('heading', { name: 'Darjeeling' })"].broken, 1); // only by a similar name
    assert.ok(by["locator('header > nav > a:nth-child(1)')"].broken > 0);
    assert.match(by["getByRole('heading', { name: 'Darjeeling' })"].site.file, /shop\.spec\.ts$/);
    // toHaveCount(3) is about a list, not one element.
    assert.equal(by["locator('.card')"], undefined);
    assert.equal(summary.locators, results.length);
    assert.match(fs.readFileSync(path.join(report, 'index.html'), 'utf8'), /Darjeeling/);
    assert.ok(!fs.existsSync(path.join(root, '.domquake')), 'temporary files are removed');
  });

  test('failUnder and failOnWrong fail the run', async () => {
    const [low, wrong] = [await run([pw, 'test', '-c', path.join(project, 'strict.config.ts')], { DOMQUAKE: '1' }),
      await run([pw, 'test', '-c', path.join(project, 'nowrong.config.ts')], { DOMQUAKE: '1' })];
    assert.equal(low.code, 1, low.out);
    assert.match(low.out, /below failUnder \(99%\)/);
    assert.equal(wrong.code, 1, wrong.out);
    assert.match(wrong.out, /silently point at the wrong element/);
  });
});

describe('command line', () => {
  test('shakes a file and prints a suggestion', async () => {
    const r = await run([cli, 'examples/shop.html', '.nav-link >> nth=2', "getByRole('link', { name: 'Sign In' })"]);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /WRONG New neighbour/);
    assert.match(r.out, /try {3}getByRole\('link', { name: 'Sign In' }\)/);
  });

  test('--json, --quakes and --test-id', async () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dq-')), 'a.html');
    fs.writeFileSync(file, '<b data-qa="x">Hi</b>');
    const r = await run([cli, file, "getByTestId('x')", '--test-id', 'data-qa', '--quakes', 'wrap,shell', '--json']);
    assert.deepEqual(JSON.parse(r.out)[0].results.map((q) => [q.id, q.verdict]), [['wrap', 'ok'], ['shell', 'ok']]);
  });

  test('clear errors for bad input', async () => {
    assert.match((await run([cli, 'nope.html', 'a'])).out, /No such file: nope\.html/);
    assert.match((await run([cli, 'examples/shop.html', 'a', '--quakes', 'zzz'])).out, /Unknown quake: zzz/);
    assert.match((await run([cli, 'examples/shop.html', 'a', '--nope'])).out, /Unknown option --nope/);
    assert.equal((await run([cli])).code, 2);
  });
});
