'use strict';
/**
 * When a locator points at the wrong element, does that element carry the same text as the
 * right one? If so, logging or comparing the text of the clicked element does not reveal it.
 *
 *   node study/same-text.js        writes study/same-text.json
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');
const { shuffled, readPages, styles, eachPage, isTarget, percent } = require('./common.js');

const PER_PAGE = 15;
const WORKERS = 5;
const STYLES = ['Tag and position (nth)', 'CSS path from devtools', 'Absolute XPath']; // the ones that count
const rows = [];

async function studyPage(lab, url, seed) {
  const { page } = lab;
  const quakes = (await lab.quakes()).filter((q) => !q.optional).map((q) => q.id);
  const count = await page.evaluate(() => {
    window.__pool = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea')]
      .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility === 'visible');
    window.__text = (e) => {
      const image = e.querySelector('img[alt]');
      const raw = e.getAttribute('aria-label') || e.textContent.trim() || e.getAttribute('alt') || e.getAttribute('value') || e.getAttribute('placeholder') || (image && image.alt);
      return (raw || '').replace(/\s+/g, ' ').trim();
    };
    return window.__pool.length;
  });
  if (count < 3) throw new Error(`only ${count} elements, probably a bot check`);
  for (const element of shuffled(count, seed).slice(0, PER_PAGE)) {
    const right = await page.evaluate((i) => {
      window.__domquake.setTarget(window.__pool[i]);
      return { tag: window.__pool[i].localName, text: window.__text(window.__pool[i]) };
    }, element);
    const specs = await page.evaluate(styles);
    const lanes = [];
    for (const style of STYLES) {
      const locator = page.locator(specs[style].css);
      if (await isTarget(locator)) lanes.push({ style, locator });
    }
    for (const quake of quakes) {
      if (!await page.evaluate((q) => window.__domquake.apply(q).applied, quake)) continue;
      for (const { style, locator } of lanes) {
        const found = await locator.evaluateAll((els) => {
          const { verdict } = window.__domquake.judge(els);
          return { verdict, text: verdict === 'wrong' ? window.__text(els[0]) : null };
        });
        rows.push({ url, element, style, quake, tag: right.tag, wrong: found.verdict === 'wrong', same: found.text === right.text, empty: !right.text });
      }
    }
  }
}

function summarise(list) {
  const wrong = list.filter((r) => r.wrong);
  const same = wrong.filter((r) => r.same);
  return { wrongElement: wrong.length, sameText: same.length, percent: percent(same.length, wrong.length), withNoTextAtAll: same.filter((r) => r.empty).length };
}

(async () => {
  const browser = await chromium.launch();
  const pages = await eachPage(browser, readPages('pages.txt'), WORKERS, studyPage);
  await browser.close();
  const nth = rows.filter((r) => r.style === STYLES[0]);
  const group = (key) => Object.fromEntries([...new Set(nth.filter((r) => r.wrong).map((r) => r[key]))].map((v) => [v, summarise(nth.filter((r) => r[key] === v))]));
  const result = {
    made: new Date().toISOString().slice(0, 10),
    pages: pages.length,
    elements: new Set(rows.map((r) => `${r.url} ${r.element}`)).size,
    byStyle: Object.fromEntries(STYLES.map((s) => [s, summarise(rows.filter((r) => r.style === s))])),
    nthByQuake: group('quake'),
    nthByTag: group('tag'),
  };
  fs.writeFileSync(path.join(__dirname, 'same-text.json'), `${JSON.stringify(result, null, 2)}\n`);
  console.log(JSON.stringify(result, null, 1));
})();
