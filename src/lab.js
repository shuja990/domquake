'use strict';
const { installDomquake } = require('./quakes.browser.js');
const { restoreSnapshot } = require('./snapshot.browser.js');

const BLANK = '<!doctype html><html><head><style>img,svg,canvas,video,iframe{min-width:1px;min-height:1px}</style></head><body></body></html>';
const quote = (v) => `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;

/** [['getByRole','button',{name:'Save'}]] becomes getByRole('button', { name: 'Save' }) */
function chainToCode(chain) {
  return chain.map(([method, ...args]) => `${method}(${args.map((a) => (a && typeof a === 'object'
    ? `{ ${Object.entries(a).map(([k, v]) => `${k}: ${typeof v === 'string' ? quote(v) : v}`).join(', ')} }`
    : quote(a))).join(', ')})`).join('.');
}

/**
 * The lab is a separate, empty page. Scripts are off and the network is blocked, so shaking
 * a copy of your page in here can never touch your app or your data.
 */
class Lab {
  static async open(browser) {
    const context = await browser.newContext({ javaScriptEnabled: false, serviceWorkers: 'block' });
    await context.route('**/*', (route) => route.abort());
    const page = await context.newPage();
    await page.setContent(BLANK);
    await page.evaluate(`window.__domquake = (${installDomquake})()`);
    return new Lab(context, page);
  }

  constructor(context, page) {
    this.context = context;
    this.page = page;
    this.loaded = null;
  }

  async load(snapshot) {
    if (this.loaded === snapshot) return;
    await this.page.evaluate(restoreSnapshot, snapshot);
    this.loaded = snapshot;
  }

  quakes() {
    return this.page.evaluate(() => window.__domquake.list());
  }

  fromChain(chain, testIdAttribute) {
    return chain.reduce((scope, [method, ...args]) => (method === 'getByTestId'
      ? scope.locator(`internal:testid=[${testIdAttribute}=${JSON.stringify(args[0])}s]`)
      : scope[method](...args)), this.page);
  }

  /**
   * Shake one locator.
   * @param {import('@playwright/test').Locator} locator  a locator that belongs to this.page
   */
  async shake(locator, { quakes, suggest = true, testIdAttribute = 'data-testid' } = {}) {
    const { page } = this;
    let count;
    try {
      count = await locator.count();
    } catch (e) {
      return { status: 'skipped', reason: `Playwright could not read this locator: ${e.message.split('\n')[0]}` };
    }
    if (count === 0) return { status: 'skipped', reason: 'It finds nothing in the copy of the page' };
    if (count > 1) return { status: 'skipped', reason: `It matches ${count} elements. Only locators for a single element can be shaken` };
    const element = await locator.evaluateAll((els) => {
      window.__domquake.setTarget(els[0]);
      return window.__domquake.describe(els[0]);
    });

    const all = await this.quakes();
    const chosen = all.filter((q) => (quakes ? quakes.includes(q.id) : !q.optional));
    const lanes = [{ locator, results: [] }];
    if (suggest) lanes.push(...await this.suggestions(testIdAttribute));

    for (const quake of chosen) {
      const outcome = await page.evaluate((id) => window.__domquake.apply(id), quake.id);
      if (!outcome.applied) {
        lanes[0].results.push({ id: quake.id, verdict: 'skipped', note: outcome.error });
        continue;
      }
      await Promise.all(lanes.map(async (lane) => {
        const judged = await lane.locator.evaluateAll((els) => window.__domquake.judge(els));
        lane.results.push({ id: quake.id, note: outcome.note, ...judged });
      }));
    }
    await page.evaluate(() => window.__domquake.undo());

    const [main, ...others] = lanes.map((lane) => ({ code: lane.code, ...score(lane.results) }));
    const result = { status: 'shaken', element, ...main };
    delete result.code;
    // First one wins a tie, because candidates come in order of preference.
    const best = others.reduce((a, b) => (!a || rank(b) > rank(a) ? b : a), null);
    // Tripping only over a similar name is normal for a good role or label locator. Do not nag.
    const fine = main.results.every((r) => ['ok', 'skipped'].includes(r.verdict) || r.id === 'similar');
    if (best && !fine && rank(best) > rank(main)) {
      result.better = { code: best.code, survived: best.survived, shaken: best.shaken, results: best.results };
    }
    return result;
  }

  async suggestions(testIdAttribute) {
    const chains = await this.page.evaluate((a) => window.__domquake.candidates(a), testIdAttribute);
    const lanes = [];
    for (const chain of chains) {
      if (lanes.length >= 10) break;
      const locator = this.fromChain(chain, testIdAttribute);
      try {
        const hits = await locator.evaluateAll((els) => els.length === 1 && els[0] === window.__domquake.target);
        if (hits) lanes.push({ locator, code: chainToCode(chain), results: [] });
      } catch { /* not a valid guess, move on */ }
    }
    return lanes;
  }

  close() {
    return this.context.close();
  }
}

// Pointing at the wrong element is worse than failing: the test may keep passing.
const rank = (s) => s.survived - s.wrong * 0.5;

function score(results) {
  const ran = results.filter((r) => r.verdict !== 'skipped');
  const count = (v) => ran.filter((r) => r.verdict === v).length;
  const survived = count('ok');
  return { results, shaken: ran.length, survived, broken: ran.length - survived, wrong: count('wrong'), percent: ran.length ? Math.round((survived / ran.length) * 100) : 100 };
}

module.exports = { Lab, chainToCode, score };
