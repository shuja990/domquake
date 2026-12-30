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
const { readPages, eachPage, percent } = require('./common.js');

const WORKERS = 6;
const found = [];

/** Runs in the lab page. A list here is three or more neighbours with the same tag and class, each with something to click or fill in. */
function countLabels() {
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
  const count = { lists: lists.length, items: 0, heading: 0, firstText: 0, firstDifferentText: 0 };
  for (const list of lists) {
    const texts = list.map(textsOf);
    const headings = list.map((el) => squash((el.querySelector('h1, h2, h3, h4, h5, h6, [role=heading]') || {}).textContent));
    const first = texts.map((t) => t[0] || '');
    const isUnique = (all, i) => !!all[i] && all.filter((x) => x === all[i]).length === 1;
    list.forEach((_, i) => {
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
