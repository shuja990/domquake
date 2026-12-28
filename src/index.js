'use strict';
const path = require('path');
const { Lab } = require('./lab.js');
const { takeSnapshot } = require('./snapshot.browser.js');

const isOn = () => !!process.env.DOMQUAKE && !['0', 'false', 'off'].includes(process.env.DOMQUAKE);

/** Use the Playwright copy that belongs to the project, never a second one. */
function findPlaywright() {
  const paths = [process.cwd(), __dirname];
  for (const name of ['@playwright/test', 'playwright/test']) {
    try {
      return require(require.resolve(name, { paths }));
    } catch (e) {
      if (e.code !== 'MODULE_NOT_FOUND') throw e;
    }
  }
  throw new Error('domquake needs @playwright/test. Install it with: npm install -D @playwright/test');
}

/**
 * Wrap your Playwright config. Does nothing at all unless the DOMQUAKE environment variable is set.
 */
function withDomquake(config, options = {}) {
  if (!isOn()) return config;
  const dir = process.env.DOMQUAKE_DIR || path.resolve(process.cwd(), '.domquake');
  process.env.DOMQUAKE_DIR = dir; // test workers inherit this
  if (process.env.TEST_WORKER_INDEX !== undefined) {
    const { Recorder } = require('./record.js');
    new Recorder(dir, findPlaywright()).install();
    return config;
  }
  const own = [require.resolve('./reporter.js'), options];
  const theirs = config.reporter;
  const list = Array.isArray(theirs) ? theirs : [[theirs || (process.env.CI ? 'dot' : 'list')]];
  return { ...config, reporter: [...list, own] };
}

/**
 * Shake one locator from inside a test or a script.
 *   const result = await shake(page.getByRole('button', { name: 'Save' }));
 */
async function shake(locator, options = {}) {
  const page = locator.page();
  const browser = page.context().browser();
  if (!browser) throw new Error('domquake: shake() needs a normal browser, not a persistent context');
  const frame = locator._frame || page.mainFrame();
  const lab = await Lab.open(browser);
  try {
    await lab.load(await frame.evaluate(takeSnapshot));
    return await lab.shake(lab.page.locator(locator._selector), options);
  } finally {
    await lab.close();
  }
}

exports.withDomquake = withDomquake;
exports.shake = shake;
exports.Lab = Lab;
exports.takeSnapshot = takeSnapshot;
exports.findPlaywright = findPlaywright;
