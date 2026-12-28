'use strict';
const { before, after } = require('node:test');
const { chromium } = require('@playwright/test');
const { Lab, takeSnapshot } = require('../src/index.js');

/** Opens one browser per test file. page(html) gives a live page, lab(html) gives a loaded lab. */
function useBrowser() {
  let browser;
  before(async () => { browser = await chromium.launch(); });
  after(() => browser.close());
  const page = async (html) => {
    const p = await browser.newPage();
    await p.setContent(html);
    return p;
  };
  const lab = async (html) => {
    const p = await page(html);
    const l = await Lab.open(browser);
    await l.load(await p.evaluate(takeSnapshot));
    await p.close();
    return l;
  };
  /** Shake one selector with one quake and return its verdict. */
  const verdict = async (html, pick, quake) => {
    const l = await lab(html);
    try {
      const r = await l.shake(pick(l.page), { quakes: [quake], suggest: false });
      if (r.status !== 'shaken') throw new Error(r.reason);
      return r.results[0];
    } finally {
      await l.close();
    }
  };
  return { page, lab, verdict, browser: () => browser };
}

module.exports = { useBrowser };
