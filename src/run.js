'use strict';
const fs = require('fs');
const path = require('path');
const { Lab } = require('./lab.js');

/** Read what the test workers saved. The same locator on the same line counts once. */
function readRecords(dir) {
  if (!fs.existsSync(dir)) return [];
  const byKey = new Map();
  for (const f of fs.readdirSync(dir).filter((n) => /^worker-.*\.jsonl$/.test(n))) {
    for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean)) {
      const r = JSON.parse(line);
      const key = `${r.site ? `${r.site.file}:${r.site.line}` : r.test}|${r.selector}`;
      const known = byKey.get(key);
      if (!known) byKey.set(key, { ...r, tests: [r.test].filter(Boolean) });
      else if (r.test && !known.tests.includes(r.test)) known.tests.push(r.test);
    }
  }
  return [...byKey.values()].sort((a, b) => (a.site?.file || '').localeCompare(b.site?.file || '') || (a.site?.line || 0) - (b.site?.line || 0));
}

async function launch(playwright, wanted = {}) {
  const { name = 'chromium', channel, executablePath } = wanted || {};
  return playwright[name].launch({ channel, executablePath, headless: true });
}

/** Shake every recorded locator. Locators seen on the same page copy share one lab page. */
async function shakeRecords({ dir, records, playwright, options = {}, workers = 4, onProgress = () => {} }) {
  if (!records.length) return [];
  const groups = new Map();
  const results = [];
  for (const r of records) {
    if (r.skip) { results.push({ ...r, status: 'skipped', reason: r.skip }); continue; }
    if (!groups.has(r.snapshot)) groups.set(r.snapshot, []);
    groups.get(r.snapshot).push(r);
  }
  const queue = [...groups.entries()];
  if (queue.length) {
    const browser = await launch(playwright, records.find((r) => r.browser)?.browser);
    try {
      let finished = 0;
      await Promise.all(Array.from({ length: Math.min(workers, queue.length) }, async () => {
        const lab = await Lab.open(browser);
        while (queue.length) {
          const [id, group] = queue.shift();
          await lab.load(JSON.parse(fs.readFileSync(path.join(dir, `${id}.json`), 'utf8')));
          for (const r of group) {
            let result;
            try {
              result = await lab.shake(lab.page.locator(r.selector), { quakes: options.quakes, testIdAttribute: r.testIdAttribute });
            } catch (e) {
              result = { status: 'skipped', reason: `domquake hit a problem: ${e.message.split('\n')[0]}` };
            }
            results.push({ ...r, ...result });
            onProgress(++finished);
          }
        }
        await lab.close();
      }));
    } finally {
      await browser.close();
    }
  }
  const order = new Map(records.map((r, i) => [r.selector + JSON.stringify(r.site), i]));
  return results.sort((a, b) => order.get(a.selector + JSON.stringify(a.site)) - order.get(b.selector + JSON.stringify(b.site)));
}

function summarise(results) {
  const shaken = results.filter((r) => r.status === 'shaken');
  const total = shaken.reduce((n, r) => n + r.shaken, 0);
  const survived = shaken.reduce((n, r) => n + r.survived, 0);
  const byQuake = {};
  for (const r of shaken) {
    for (const q of r.results) {
      if (q.verdict === 'skipped') continue;
      const row = (byQuake[q.id] ||= { ran: 0, broke: 0, wrong: 0 });
      row.ran++;
      if (q.verdict !== 'ok') row.broke++;
      if (q.verdict === 'wrong') row.wrong++;
    }
  }
  return {
    locators: shaken.length,
    skipped: results.length - shaken.length,
    percent: total ? Math.round((survived / total) * 100) : 100,
    unbroken: shaken.filter((r) => r.broken === 0).length,
    wrong: shaken.filter((r) => r.wrong > 0).length,
    byQuake,
  };
}

module.exports = { readRecords, shakeRecords, summarise, launch };
