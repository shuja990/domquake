'use strict';
/**
 * Many lists are plain <div>s. What names one item in such a list: its heading, its first
 * text, or the first text that the other items do not have?
 *
 *   node study/list-labels.js      writes study/list-labels.json
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');
const { readPages, eachPage, percent, divLists } = require('./common.js');

const WORKERS = 6;
const found = [];

/** Runs in the lab page. */
function countLabels() {
  const squash = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const lists = window.__divLists();
  const count = { lists: lists.length, items: 0, heading: 0, firstText: 0, firstDifferentText: 0 };
  for (const { items, texts } of lists) {
    const headings = items.map((el) => squash((el.querySelector('h1, h2, h3, h4, h5, h6, [role=heading]') || {}).textContent));
    const first = texts.map((t) => t[0] || '');
    const isUnique = (all, i) => !!all[i] && all.filter((x) => x === all[i]).length === 1;
    items.forEach((_, i) => {
      count.items++;
      if (isUnique(headings, i)) count.heading++;
      if (isUnique(first, i)) count.firstText++;
      if (texts[i].some((t) => !texts.some((other, j) => j !== i && other.includes(t)))) count.firstDifferentText++;
    });
  }
  return count;
}

(async () => {
  const browser = await chromium.launch();
  await eachPage(browser, [...readPages('pages.txt'), ...readPages('shadow-pages.txt')], WORKERS, async (lab, url) => {
    await lab.page.evaluate(`window.__divLists = ${divLists}`);
    found.push({ url, ...await lab.page.evaluate(countLabels) });
  });
  await browser.close();
  const sum = (key) => found.reduce((n, f) => n + f[key], 0);
  const items = sum('items');
  const result = {
    made: new Date().toISOString().slice(0, 10),
    pagesWithLists: found.filter((f) => f.lists).length,
    lists: sum('lists'),
    items,
    tellsItemsApart: Object.fromEntries(['heading', 'firstText', 'firstDifferentText'].map((k) => [k, percent(sum(k), items)])),
  };
  fs.writeFileSync(path.join(__dirname, 'list-labels.json'), `${JSON.stringify(result, null, 2)}\n`);
  console.log(result);
})();
