'use strict';
/**
 * Do locators break more often inside shadow DOM? Opens public pages that use web components
 * and shakes random links, buttons and fields from inside shadow roots. Elements outside
 * shadow roots, on the same pages, are the comparison.
 *
 *   node study/shadow.js           writes study/shadow.json and study/shadow.md
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');
const { Lab, takeSnapshot } = require('../src/index.js');

const PAGES = fs.readFileSync(path.join(__dirname, 'shadow-pages.txt'), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && l[0] !== '#');
const PER_SIDE = 15;
const WORKERS = 5;
const STYLES = ['getByRole with name', 'getByRole with exact name', 'Element id', 'CSS class', 'Tag and position (nth)', 'CSS path from devtools', 'Absolute XPath'];

// Small seeded random generator, so the same page always gives the same sample.
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Runs in the lab page. Paths stop at the shadow root, the same as "Copy selector" in devtools. */
function styles() {
  const dq = window.__domquake;
  const t = dq.target;
  const same = (el) => [...el.parentNode.children].filter((s) => s.localName === el.localName);
  const xpath = (el) => (el.parentNode === document || !el.parentNode.children || el.parentNode.host ? `/${el.localName}`
    : `${xpath(el.parentElement)}/${el.localName}${same(el).length === 1 ? '' : `[${same(el).indexOf(el) + 1}]`}`);
  const cssPath = (el) => {
    const parts = [];
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const id = e.getAttribute('id');
      if (id && !dq.looksGenerated(id) && e.getRootNode().querySelectorAll('#' + CSS.escape(id)).length === 1) { parts.unshift('#' + CSS.escape(id)); break; }
      parts.unshift(`${CSS.escape(e.localName)}:nth-child(${[...e.parentNode.children].indexOf(e) + 1})`);
    }
    return parts.join(' > ');
  };
  const classes = (t.getAttribute('class') || '').split(/\s+/).filter(Boolean).map((c) => '.' + CSS.escape(c));
  const role = dq.candidates('data-testid').find((c) => c.length === 1 && c[0][0] === 'getByRole' && c[0][2]);
  const id = t.getAttribute('id');
  return {
    tag: t.localName,
    role: role && role[0],
    id: id && '#' + CSS.escape(id),
    classes: classes.length ? [...new Set([...classes, ...classes.map((c) => t.localName + c), t.localName + classes.join('')])] : [],
    cssPath: cssPath(t),
    xpath: 'xpath=' + xpath(t),
  };
}

async function studyPage(browser, url, seed) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-GB' });
  const page = await context.newPage();
  let snapshot;
  try {
    await page.goto(url, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(2000);
    snapshot = await page.evaluate(takeSnapshot);
  } finally {
    await context.close();
  }
  const lab = await Lab.open(browser);
  try {
    await lab.load(snapshot);
    const quakes = await lab.quakes();
    const counts = await lab.page.evaluate(() => {
      const wanted = 'a[href], button, input:not([type=hidden]), select, textarea';
      const visible = (e) => e.getClientRects().length && getComputedStyle(e).visibility === 'visible';
      const find = (root) => [...root.querySelectorAll(wanted)].filter(visible);
      const pools = { outside: find(document), inside: [] };
      const walk = (root) => { for (const e of root.querySelectorAll('*')) if (e.shadowRoot) { pools.inside.push(...find(e.shadowRoot)); walk(e.shadowRoot); } };
      walk(document);
      window.__pools = pools;
      return { inside: pools.inside.length, outside: pools.outside.length };
    });
    const isTarget = (l) => l.evaluateAll((els) => els.length === 1 && els[0] === window.__domquake.target).catch(() => false);
    const rows = [];
    for (const side of ['inside', 'outside']) {
      const random = rng(seed);
      const order = Array.from({ length: counts[side] }, (_, i) => i);
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      for (const index of order.slice(0, PER_SIDE)) {
        await lab.page.evaluate(([s, i]) => window.__domquake.setTarget(window.__pools[s][i]), [side, index]);
        const w = await lab.page.evaluate(styles);
        const position = await lab.page.locator(`css=${w.tag}`).evaluateAll((els) => els.indexOf(window.__domquake.target));
        const wanted = {
          'getByRole with name': w.role && [lab.fromChain([w.role], 'data-testid')],
          'getByRole with exact name': w.role && [lab.fromChain([[w.role[0], w.role[1], { ...w.role[2], exact: true }]], 'data-testid')],
          'Element id': w.id && [lab.page.locator(w.id)],
          'CSS class': w.classes.length && w.classes.map((c) => lab.page.locator(c)),
          'Tag and position (nth)': [lab.page.locator(`css=${w.tag}`).nth(position)],
          'CSS path from devtools': [lab.page.locator(w.cssPath)],
          'Absolute XPath': [lab.page.locator(w.xpath)],
        };
        const lanes = [];
        for (const style of STYLES) {
          let locator = null;
          for (const l of wanted[style] || []) if (!locator && await isTarget(l)) locator = l;
          lanes.push({ style, locator, results: {} });
        }
        for (const q of quakes) {
          const o = await lab.page.evaluate((id) => window.__domquake.apply(id), q.id);
          if (o.error) console.log(`   ! ${q.id} on ${url}: ${o.error}`);
          if (!o.applied) continue;
          await Promise.all(lanes.filter((l) => l.locator).map(async (l) => { l.results[q.id] = await l.locator.evaluateAll((els) => window.__domquake.judge(els).verdict); }));
        }
        for (const { style, locator, results } of lanes) rows.push({ url, side, element: index, style, works: !!locator, results });
      }
    }
    return { rows, counts };
  } finally {
    await lab.close();
  }
}

function summarise(rows) {
  const percent = (a, b) => (b ? Math.round((a / b) * 100) : null);
  const table = {};
  for (const side of ['inside', 'outside']) {
    const mine = rows.filter((r) => r.side === side);
    const elements = new Set(mine.map((r) => `${r.url} ${r.element}`)).size;
    table[side] = { elements, sites: new Set(mine.map((r) => r.url)).size, styles: {} };
    for (const style of STYLES) {
      const works = mine.filter((r) => r.style === style && r.works);
      const shakes = works.flatMap((r) => Object.entries(r.results).filter(([id]) => id !== 'translate').map(([, v]) => v));
      const text = works.map((r) => r.results.translate).filter(Boolean);
      table[side].styles[style] = {
        locators: works.length,
        sites: new Set(works.map((r) => r.url)).size,
        works: percent(works.length, elements),
        shakes: shakes.length,
        survives: percent(shakes.filter((v) => v === 'ok').length, shakes.length),
        wrong: percent(works.filter((r) => Object.entries(r.results).some(([id, v]) => id !== 'translate' && v === 'wrong')).length, works.length),
        textReplaced: percent(text.filter((v) => v === 'ok').length, text.length),
      };
    }
  }
  return table;
}

(async () => {
  const browser = await chromium.launch();
  const rows = [];
  const pages = [];
  const queue = [...PAGES.entries()];
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    while (queue.length) {
      const [i, url] = queue.shift();
      const started = Date.now();
      try {
        const r = await studyPage(browser, url, i + 1);
        if (!r.counts.inside) throw new Error('no links, buttons or fields inside shadow roots');
        rows.push(...r.rows);
        pages.push({ url, ...r.counts });
        console.log(`${url}  ${r.counts.inside} inside, ${r.counts.outside} outside  ${Date.now() - started}ms`);
      } catch (e) {
        console.log(`${url}  skipped: ${e.message.split('\n')[0]}`);
      }
    }
  }));
  await browser.close();
  const table = summarise(rows);
  fs.writeFileSync(path.join(__dirname, 'shadow.json'), `${JSON.stringify({ made: new Date().toISOString().slice(0, 10), pages, ...table }, null, 2)}\n`);
  if (process.env.ROWS) fs.writeFileSync(process.env.ROWS, JSON.stringify(rows));
  const show = (v) => (v === null ? '-' : `${v}%`);
  const lines = [
    `${table.inside.elements} elements inside shadow roots and ${table.outside.elements} outside, on ${pages.length} sites`, '',
    '| Locator style | Can be used: inside | outside | Survives: inside | outside | Can hit wrong element: inside | outside | Locators: inside | outside |',
    '|---|---|---|---|---|---|---|---|---|',
    ...STYLES.map((s) => { const [a, b] = [table.inside.styles[s], table.outside.styles[s]]; return `| ${s} | ${show(a.works)} | ${show(b.works)} | ${show(a.survives)} | ${show(b.survives)} | ${show(a.wrong)} | ${show(b.wrong)} | ${a.locators} | ${b.locators} |`; }),
  ];
  fs.writeFileSync(path.join(__dirname, 'shadow.md'), `${lines.join('\n')}\n`);
  console.log(`\n${lines.join('\n')}`);
})();
