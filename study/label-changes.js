'use strict';
/**
 * The first text that differs is a good name for an item in a list (see list-labels.js). But
 * does that text change by itself, like "2 minutes ago"? Opens every page twice and compares.
 *
 *   node study/label-changes.js    writes study/label-changes.json
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');
const { readPages, eachPage, divLists } = require('./common.js');

const WORKERS = 8;

/** Runs in the lab page. */
function readLabels() {
  const looksLikeItMoves = (t) => (t.length < 40 && /\b(ago|just now|yesterday|today|minutes?|mins?|hours?|hrs?|days?|weeks?|months?)\b/i.test(t)) ||
    /\b\d{1,2}:\d{2}\b/.test(t) || /^[\d.,\s%+$€£¥kKmM#]+$/.test(t) ||
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d/i.test(t) ||
    /\d+\s*(stars?|views?|likes?|comments?|downloads?|points?|reviews?|left)\b/i.test(t);
  return window.__divLists().flatMap(({ items, texts }) => items.map((el, i) => {
    const link = el.matches('a') ? el : el.querySelector('a[href]');
    const different = texts[i].filter((t) => !texts.some((other, j) => j !== i && other.includes(t)));
    return { href: link && link.getAttribute('href'), label: different[0] || null, moves: !!different[0] && looksLikeItMoves(different[0]), steady: different.some((t) => !looksLikeItMoves(t)) };
  }));
}

(async () => {
  const browser = await chromium.launch();
  const urls = [...readPages('pages.txt'), ...readPages('shadow-pages.txt')];
  const visits = [];
  for (let i = 0; i < 2; i++) {
    const visit = { started: Date.now(), pages: {} };
    await eachPage(browser, urls, WORKERS, async (lab, url) => {
      await lab.page.evaluate(`window.__divLists = ${divLists}`);
      visit.pages[url] = await lab.page.evaluate(readLabels);
    });
    visits.push(visit);
  }
  await browser.close();
  const [first, second] = visits;
  const items = Object.entries(first.pages).flatMap(([url, list]) => list.map((item) => ({ url, ...item })));
  const labelled = items.filter((x) => x.label);
  const changed = [];
  let same = 0;
  for (const x of labelled) {
    // The link tells us it is the same item. Items that share a link cannot be compared.
    const before = first.pages[x.url].filter((y) => x.href && y.href === x.href);
    const after = (second.pages[x.url] || []).filter((y) => x.href && y.href === x.href);
    if (before.length !== 1 || after.length !== 1) continue;
    if (after[0].label === x.label) same++;
    else changed.push([x.url, x.label, after[0].label]);
  }
  const result = {
    made: new Date().toISOString().slice(0, 10),
    items: items.length,
    withLabel: labelled.length,
    looksLikeTimeOrNumber: labelled.filter((x) => x.moves).length,
    ofThoseWithASteadierText: labelled.filter((x) => x.moves && x.steady).length,
    secondsApart: Math.round((second.started - first.started) / 1000),
    compared: same + changed.length,
    changed,
  };
  fs.writeFileSync(path.join(__dirname, 'label-changes.json'), `${JSON.stringify(result, null, 2)}\n`);
  console.log(result);
})();
