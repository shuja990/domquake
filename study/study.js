'use strict';
/**
 * Which locator styles survive best? Opens public pages, picks random buttons, links and
 * fields, writes several styles of locator for each one, and shakes them all.
 *
 *   node study/study.js            writes study/results.json
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');
const { Lab, takeSnapshot } = require('../src/index.js');

const PAGES = fs.readFileSync(path.join(__dirname, 'pages.txt'), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && l[0] !== '#');
const PER_PAGE = 25;
const WORKERS = 6; // different sites at once, never the same site twice

// Small seeded random generator, so the same page always gives the same sample.
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Runs in the lab page. Writes locators for the current target the way people and tools do. */
function styles() {
  const dq = window.__domquake;
  const t = dq.target;
  const nthOfType = (el) => [...el.parentElement.children].filter((s) => s.localName === el.localName).indexOf(el) + 1;
  const isOnlyOfType = (el) => [...el.parentElement.children].filter((s) => s.localName === el.localName).length === 1;
  const abs = (el) => (el === document.documentElement ? '/html' : `${abs(el.parentElement)}/${el.localName}${isOnlyOfType(el) ? '' : `[${nthOfType(el)}]`}`);
  const cssPath = (el) => {
    const parts = [];
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const id = e.getAttribute('id');
      if (id && !dq.looksGenerated(id) && document.querySelectorAll('#' + CSS.escape(id)).length === 1) { parts.unshift('#' + CSS.escape(id)); break; }
      parts.unshift(`${CSS.escape(e.localName)}:nth-child(${[...e.parentElement.children].indexOf(e) + 1})`);
    }
    return parts.join(' > ');
  };
  const one = (css) => { try { const m = document.querySelectorAll(css); return m.length === 1 && m[0] === t; } catch { return false; } };
  const classes = (t.getAttribute('class') || '').split(/\s+/).filter(Boolean).map((c) => '.' + CSS.escape(c));
  const byClass = [...classes, ...classes.map((c) => t.localName + c), t.localName + classes.join('')].find((s) => s !== t.localName && one(s));
  const sameTag = [...document.getElementsByTagName(t.localName)];
  const id = t.getAttribute('id');
  const out = {
    'Absolute XPath': { css: 'xpath=' + abs(t) },
    'CSS path from devtools': { css: cssPath(t) },
    'Tag and position (nth)': { css: `css=${t.localName} >> nth=${sameTag.indexOf(t)}` },
  };
  if (byClass) out['CSS class'] = { css: byClass };
  if (id && one('#' + CSS.escape(id))) out['Element id'] = { css: '#' + CSS.escape(id) };
  const chains = dq.candidates('data-testid');
  const text = (t.textContent || '').replace(/\s+/g, ' ').trim();
  const pick = (m, f = () => true) => chains.find((c) => c.length === 1 && c[0][0] === m && f(c[0]));
  if (pick('getByRole', (c) => c[2])) {
    const [m, role, opts] = pick('getByRole')[0];
    out['getByRole with name'] = { chain: [[m, role, opts]] };
    out['getByRole with exact name'] = { chain: [[m, role, { ...opts, exact: true }]] };
  }
  if (pick('getByLabel')) out.getByLabel = { chain: pick('getByLabel') };
  if (pick('getByTestId')) out.getByTestId = { chain: pick('getByTestId') };
  if (text && text.length <= 60 && !t.children.length) {
    out.getByText = { chain: [['getByText', text]] };
    if (!text.includes("'")) out['XPath by exact text'] = { css: `xpath=//${t.localName}[text()='${text}']` };
  }
  return out;
}

async function studyPage(browser, url, seed) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-GB' });
  const page = await context.newPage();
  let snapshot;
  try {
    await page.goto(url, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(1500);
    snapshot = await page.evaluate(takeSnapshot);
  } finally {
    await context.close();
  }
  const lab = await Lab.open(browser);
  try {
    await lab.load(snapshot);
    const ids = (await lab.quakes()).map((q) => q.id);
    const count = await lab.page.evaluate(() => {
      const root = document.documentElement;
      window.__pool = [...root.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea')].filter((e) => {
        const box = e.getClientRects();
        return box.length && getComputedStyle(e).visibility === 'visible';
      });
      window.__before = root.outerHTML;
      return window.__pool.length;
    });
    const random = rng(seed);
    const order = Array.from({ length: count }, (_, i) => i);
    for (let i = count - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const rows = [];
    for (const index of order.slice(0, PER_PAGE)) {
      await lab.page.evaluate((i) => window.__domquake.setTarget(window.__pool[i]), index);
      const lanes = [];
      for (const [style, spec] of Object.entries(await lab.page.evaluate(styles))) {
        const locator = spec.chain ? lab.fromChain(spec.chain, 'data-testid') : lab.page.locator(spec.css);
        let state = 'not unique';
        try { state = await locator.evaluateAll((els) => (els.length === 1 ? (els[0] === window.__domquake.target ? 'ok' : 'other') : 'not unique')); } catch { state = 'error'; }
        lanes.push({ style, state, locator, what: spec.css || JSON.stringify(spec.chain), results: {} });
      }
      const live = lanes.filter((l) => l.state === 'ok');
      for (const id of ids) {
        const o = await lab.page.evaluate((q) => window.__domquake.apply(q), id);
        if (o.error) console.log(`   ! ${id} on ${url}: ${o.error}`);
        if (!o.applied) continue;
        await Promise.all(live.map(async (l) => { l.results[id] = await l.locator.evaluateAll((els) => window.__domquake.judge(els).verdict); }));
      }
      rows.push(...lanes.map(({ locator, ...l }) => ({ url, element: index, ...l })));
    }
    const clean = await lab.page.evaluate(() => { window.__domquake.undo(); return window.__before === document.documentElement.outerHTML; });
    return { rows, clean, count };
  } finally {
    await lab.close();
  }
}

(async () => {
  const browser = await chromium.launch();
  const rows = [];
  const pages = [];
  const queue = [...PAGES.entries()];
  const one = async ([i, url]) => {
    const started = Date.now();
    try {
      const r = await studyPage(browser, url, i + 1);
      if (r.count < 3) throw new Error(`only ${r.count} elements, probably a bot check`);
      if (!r.clean) throw new Error('the page was not put back exactly, this is a bug');
      pages.push({ url, elements: new Set(r.rows.map((x) => x.element)).size });
      rows.push(...r.rows);
      console.log(`${url}  ${pages[pages.length - 1].elements} of ${r.count} elements  ${Date.now() - started}ms`);
    } catch (e) {
      console.log(`${url}  skipped: ${e.message.split('\n')[0]}`);
    }
  };
  await Promise.all(Array.from({ length: WORKERS }, async () => { while (queue.length) await one(queue.shift()); }));
  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'results.json'), JSON.stringify({ made: new Date().toISOString().slice(0, 10), pages, rows }));
  require('./summary.js');
})();
