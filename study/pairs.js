'use strict';
/**
 * Do two page changes at once break more than each one alone? Shakes locators with every
 * change, then with every pair of changes, and compares the two.
 *
 *   node study/pairs.js            writes study/pairs.json
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');
const { shuffled, readPages, styles, eachPage, judge, isTarget, percent } = require('./common.js');

const PER_PAGE = 4;
const WORKERS = 5;
const rows = [];

async function studyPage(lab, url, seed) {
  const { page } = lab;
  const quakes = (await lab.quakes()).filter((q) => !q.optional).map((q) => q.id);
  const count = await page.evaluate(() => {
    window.__pool = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea')]
      .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility === 'visible');
    return window.__pool.length;
  });
  if (count < 3) throw new Error(`only ${count} elements, probably a bot check`);
  const apply = (id, onTop) => page.evaluate(([q, o]) => window.__domquake.apply(q, { onTop: o }).applied, [id, onTop]);
  for (const element of shuffled(count, seed).slice(0, PER_PAGE)) {
    await page.evaluate((i) => window.__domquake.setTarget(window.__pool[i]), element);
    const lanes = [];
    for (const [style, spec] of Object.entries(await page.evaluate(styles))) {
      const locator = spec.chain ? lab.fromChain(spec.chain, 'data-testid') : page.locator(spec.css);
      if (await isTarget(locator)) lanes.push({ style, locator, alone: {} });
    }
    const ran = [];
    for (const id of quakes) {
      if (!await apply(id, false)) continue;
      ran.push(id);
      await Promise.all(lanes.map(async (l) => { l.alone[id] = await judge(l.locator); }));
    }
    for (const [i, first] of ran.entries()) {
      for (const second of ran.slice(i + 1)) {
        await apply(first, false);
        if (!await apply(second, true)) continue;
        await Promise.all(lanes.map(async (l) => {
          rows.push({ url, element, style: l.style, pair: `${first} + ${second}`, alone: [l.alone[first], l.alone[second]], both: await judge(l.locator) });
        }));
      }
    }
  }
}

function summarise(list) {
  const brokeAlone = (r) => r.alone.some((v) => v !== 'ok');
  const onlyTogether = list.filter((r) => r.both !== 'ok' && !brokeAlone(r));
  const pairs = {};
  for (const r of onlyTogether) pairs[`${r.style}: ${r.pair}`] = (pairs[`${r.style}: ${r.pair}`] || 0) + 1;
  return {
    checks: list.length,
    brokenByBoth: percent(list.filter((r) => r.both !== 'ok').length, list.length, 1),
    brokenByEitherAlone: percent(list.filter(brokeAlone).length, list.length, 1),
    brokeOnlyTogether: onlyTogether.length,
    ...(onlyTogether.length ? { pairs } : {}),
  };
}

(async () => {
  const browser = await chromium.launch();
  const pages = await eachPage(browser, readPages('pages.txt'), WORKERS, studyPage);
  await browser.close();
  const byStyle = {};
  for (const style of new Set(rows.map((r) => r.style))) byStyle[style] = summarise(rows.filter((r) => r.style === style));
  const result = { made: new Date().toISOString().slice(0, 10), pages: pages.length, elements: new Set(rows.map((r) => `${r.url} ${r.element}`)).size, all: summarise(rows), byStyle };
  fs.writeFileSync(path.join(__dirname, 'pairs.json'), `${JSON.stringify(result, null, 2)}\n`);
  console.log(result);
})();
