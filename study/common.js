'use strict';
/** What the studies share: the list of pages, a repeatable random order, and the locator styles. */
const fs = require('fs');
const path = require('path');
const { Lab, takeSnapshot } = require('../src/index.js');

// Small seeded random generator, so the same page always gives the same sample.
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** 0 to count - 1 in a random order that is the same for the same seed. */
function shuffled(count, seed) {
  const random = rng(seed);
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return order;
}

const readPages = (file) => fs.readFileSync(path.join(__dirname, file), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && l[0] !== '#');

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

/**
 * Runs in the lab page. Finds lists made of plain tags: three or more neighbours with the same
 * tag and class, each with something to click or fill in. Returns the items and their texts.
 */
function divLists() {
  const squash = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const lists = [];
  for (const parent of document.body.querySelectorAll('*')) {
    const groups = {};
    for (const el of parent.children) {
      const cls = el.getAttribute('class');
      if (!cls || !['div', 'article', 'section', 'a', 'span'].includes(el.localName) || !el.getClientRects().length || el.closest('li, tr, nav')) continue;
      (groups[`${el.localName}|${cls}`] ||= []).push(el);
    }
    for (const group of Object.values(groups)) {
      if (group.length >= 3 && group.every((el) => el.matches('a, button') || el.querySelector('a[href], button, input, select'))) lists.push(group);
    }
  }
  const textsOf = (el) => {
    const out = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) if (squash(walker.currentNode.data) && !walker.currentNode.parentElement.closest('script, style, noscript')) out.push(squash(walker.currentNode.data));
    return out;
  };
  return lists.map((items) => ({ items, texts: items.map(textsOf) }));
}

/** Open every page, copy it into a lab and hand the lab to work(lab, url, seed). */
async function eachPage(browser, urls, workers, work) {
  const queue = [...urls.entries()];
  const done = [];
  await Promise.all(Array.from({ length: workers }, async () => {
    while (queue.length) {
      const [i, url] = queue.shift();
      const started = Date.now();
      let lab;
      try {
        const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-GB' });
        let snapshot;
        try {
          const page = await context.newPage();
          await page.goto(url, { waitUntil: 'load', timeout: 45000 });
          await page.waitForTimeout(1500);
          snapshot = await page.evaluate(takeSnapshot);
        } finally {
          await context.close();
        }
        lab = await Lab.open(browser);
        await lab.load(snapshot);
        await work(lab, url, i + 1);
        done.push(url);
        console.log(`${url}  ${Date.now() - started}ms`);
      } catch (e) {
        console.log(`${url}  skipped: ${e.message.split('\n')[0]}`);
      } finally {
        if (lab) await lab.close();
      }
    }
  }));
  return done;
}

const judge = (locator) => locator.evaluateAll((els) => window.__domquake.judge(els).verdict);
const isTarget = (locator) => locator.evaluateAll((els) => els.length === 1 && els[0] === window.__domquake.target).catch(() => false);
const percent = (a, b, digits = 0) => (b ? Number(((a / b) * 100).toFixed(digits)) : null);

module.exports = { shuffled, readPages, styles, divLists, eachPage, judge, isTarget, percent };
