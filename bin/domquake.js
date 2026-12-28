#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { findPlaywright, takeSnapshot, Lab } = require('../src/index.js');
const { printLocator, c } = require('../src/print.js');
const { quakeList } = require('../src/quakes.js');

const HELP = `
domquake: shake a page and see which locators fall over

Usage
  npx domquake <url or .html file> "<locator>" ["<locator>" ...]
  npx domquake quakes

Examples
  npx domquake https://demo.playwright.dev/todomvc "getByPlaceholder('What needs to be done?')"
  npx domquake page.html ".btn-primary" "//form/div[2]/button" "getByRole('button', { name: 'Save' })"

A locator is written as in a Playwright test, without "page.". A plain CSS or XPath selector works too.

Options
  --quakes a,b,c     only run these quakes
  --test-id <attr>   attribute used by getByTestId (default data-testid)
  --browser <name>   chromium, firefox or webkit (default chromium)
  --json             print the results as JSON

To shake every locator in your test suite, see withDomquake in the README.
`;

function parse(argv) {
  const opts = { rest: [] };
  const takes = { '--quakes': 'quakes', '--test-id': 'testId', '--browser': 'browser' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') opts.json = true;
    else if (a === '--help' || a === '-h') opts.help = true;
    else if (takes[a]) {
      if (argv[i + 1] === undefined) throw new Error(`${a} needs a value`);
      opts[takes[a]] = argv[++i];
    } else if (a.startsWith('--')) throw new Error(`Unknown option ${a}`);
    else opts.rest.push(a);
  }
  return opts;
}

/** The text is the user's own Playwright code from their own terminal, so it is run as code. */
function toLocator(page, text) {
  const source = text.trim().replace(/^page\./, '');
  if (/^(getBy\w+|locator)\(/.test(source)) return new Function('page', `return page.${source}`)(page);
  return page.locator(source);
}

async function main() {
  const opts = parse(process.argv.slice(2));
  const [target, ...sources] = opts.rest;
  if (target === 'quakes') {
    for (const q of quakeList()) console.log(`${c.bold(q.id.padEnd(12))} ${q.title}${q.optional ? c.dim(' (off by default)') : ''}\n${' '.repeat(13)}${c.dim(q.why)}`);
    return 0;
  }
  if (opts.help || !target || !sources.length) {
    console.log(HELP);
    return opts.help ? 0 : 2;
  }
  const quakes = opts.quakes && opts.quakes.split(',');
  const known = quakeList().map((q) => q.id);
  const unknown = (quakes || []).filter((q) => !known.includes(q));
  if (unknown.length) throw new Error(`Unknown quake: ${unknown.join(', ')}. Run "domquake quakes" for the list`);

  const playwright = findPlaywright();
  if (opts.testId) playwright.selectors.setTestIdAttribute(opts.testId);
  const type = playwright[opts.browser || 'chromium'];
  if (!type || !type.launch) throw new Error(`Unknown browser ${opts.browser}`);
  const browser = await type.launch();
  try {
    const page = await browser.newPage();
    const url = /^[a-z][a-z0-9+.-]*:\/\//i.test(target) ? target : pathToFileURL(path.resolve(target)).href;
    if (url.startsWith('file:') && !fs.existsSync(path.resolve(target.replace(/^file:\/\//, '')))) throw new Error(`No such file: ${target}`);
    await page.goto(url);
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
    const lab = await Lab.open(browser);
    await lab.load(await page.evaluate(takeSnapshot));
    const results = [];
    for (const source of sources) {
      results.push({ code: source, ...await lab.shake(toLocator(lab.page, source), { quakes, testIdAttribute: opts.testId }) });
    }
    if (opts.json) console.log(JSON.stringify(results, null, 2));
    else {
      const titles = Object.fromEntries(quakeList().map((q) => [q.id, q.title]));
      console.log('');
      results.forEach((r) => { printLocator(r, titles); console.log(''); });
    }
    return results.some((r) => r.status === 'skipped') ? 1 : 0;
  } finally {
    await browser.close();
  }
}

main().then((code) => { process.exitCode = code; }, (e) => {
  console.error(c.red(`domquake: ${e.message.split('\n')[0]}`));
  process.exitCode = 2;
});
