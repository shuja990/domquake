'use strict';
/**
 * How do getByPlaceholder and getByAltText hold up?
 *
 *   node study/placeholder-alt.js  writes study/placeholder-alt.json
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');
const { shuffled, readPages, eachPage, judge, isTarget, percent } = require('./common.js');

const PER_PAGE = 8;
const WORKERS = 5;
const KINDS = [
  { method: 'getByPlaceholder', attribute: 'placeholder', css: 'input[placeholder], textarea[placeholder]' },
  { method: 'getByAltText', attribute: 'alt', css: 'img[alt]' },
];
const rows = [];

async function studyPage(lab, url, seed) {
  const quakes = (await lab.quakes()).map((q) => q.id);
  for (const { method, attribute, css } of KINDS) {
    const count = await lab.page.evaluate(([c, a]) => {
      window.__pool = [...document.querySelectorAll(c)]
        .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility === 'visible' && e.getAttribute(a).trim());
      return window.__pool.length;
    }, [css, attribute]);
    for (const element of shuffled(count, seed).slice(0, PER_PAGE)) {
      const value = await lab.page.evaluate(([i, a]) => { window.__domquake.setTarget(window.__pool[i]); return window.__pool[i].getAttribute(a); }, [element, attribute]);
      const locator = lab.page[method](value);
      const row = { url, method, unique: await isTarget(locator), results: {} };
      rows.push(row);
      if (!row.unique) continue;
      for (const id of quakes) {
        if (await lab.page.evaluate((q) => window.__domquake.apply(q).applied, id)) row.results[id] = await judge(locator);
      }
    }
    await lab.page.evaluate(() => window.__domquake.undo());
  }
}

(async () => {
  const browser = await chromium.launch();
  const pages = await eachPage(browser, readPages('pages.txt'), WORKERS, studyPage);
  await browser.close();
  const result = { made: new Date().toISOString().slice(0, 10), pagesOpened: pages.length };
  for (const { method } of KINDS) {
    const all = rows.filter((r) => r.method === method);
    const used = all.filter((r) => r.unique);
    const verdicts = used.flatMap((r) => Object.entries(r.results)).filter(([id]) => id !== 'translate').map(([, v]) => v);
    const text = used.map((r) => r.results.translate).filter(Boolean);
    result[method] = {
      tried: all.length,
      uniqueToBeginWith: used.length,
      sites: new Set(used.map((r) => r.url)).size,
      shakes: verdicts.length,
      survives: percent(verdicts.filter((v) => v === 'ok').length, verdicts.length),
      canHitWrongElement: percent(used.filter((r) => Object.entries(r.results).some(([id, v]) => id !== 'translate' && v === 'wrong')).length, used.length),
      afterAllTextReplaced: `${text.filter((v) => v === 'ok').length} of ${text.length}`,
    };
  }
  fs.writeFileSync(path.join(__dirname, 'placeholder-alt.json'), `${JSON.stringify(result, null, 2)}\n`);
  console.log(result);
})();
