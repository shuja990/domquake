'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { takeSnapshot } = require('./snapshot.browser.js');

const ACTIONS = ['click', 'dblclick', 'fill', 'clear', 'type', 'pressSequentially', 'press', 'check', 'uncheck', 'setChecked', 'selectOption', 'selectText',
  'hover', 'tap', 'focus', 'blur', 'dragTo', 'setInputFiles', 'scrollIntoViewIfNeeded', 'textContent', 'innerText', 'innerHTML', 'inputValue', 'getAttribute'];
const PAGE_ACTIONS = ['click', 'dblclick', 'fill', 'type', 'press', 'check', 'uncheck', 'setChecked', 'selectOption', 'hover', 'tap', 'focus', 'setInputFiles',
  'textContent', 'innerText', 'innerHTML', 'inputValue', 'getAttribute'];
const WAIT = 5000;
const done = new WeakSet();

/** How long to wait for the element: never longer than the test itself would. */
const patience = (args) => {
  const own = args.map((a) => a && typeof a === 'object' && a.timeout).find((t) => typeof t === 'number' && t > 0);
  return Math.min(WAIT, own || WAIT);
};

/** The first line of the user's own code that led here, as { file, line, column }. */
function callSite(stack) {
  for (const line of stack.split('\n').slice(1)) {
    const m = line.match(/(?:\(|\bat (?:async )?)((?:file:\/\/)?(?:\/|[A-Za-z]:[\\/])[^()]*?):(\d+):(\d+)\)?$/);
    if (!m || m[1].includes('node_modules') || m[1].includes(__dirname)) continue;
    const file = m[1].startsWith('file://') ? require('url').fileURLToPath(m[1]) : m[1];
    return { file, line: +m[2], column: +m[3] };
  }
  return null;
}

/** Watches the locators a test uses and saves a copy of the page for each one. */
class Recorder {
  constructor(dir, playwright) {
    this.dir = dir;
    this.playwright = playwright;
    this.seen = new Set();
    this.out = path.join(dir, `worker-${process.pid}.jsonl`);
    fs.mkdirSync(dir, { recursive: true });
  }

  install() {
    for (const name of ['chromium', 'firefox', 'webkit']) {
      const type = this.playwright[name];
      if (!type || done.has(type)) continue;
      done.add(type);
      for (const method of ['launch', 'connect', 'connectOverCDP']) {
        const original = type[method];
        type[method] = async (...args) => {
          const browser = await original.apply(type, args);
          const o = method === 'launch' ? args[0] || {} : {};
          // The test runner may pass its launch options through private defaults.
          const d = type._playwright?._defaultLaunchOptions || type._defaultLaunchOptions || {};
          this.browser = { name, channel: o.channel || d.channel, executablePath: o.executablePath || d.executablePath };
          this.watchBrowser(browser);
          return browser;
        };
      }
      const persistent = type.launchPersistentContext;
      type.launchPersistentContext = async (...args) => {
        const context = await persistent.apply(type, args);
        this.browser = { name };
        this.watchContext(context);
        return context;
      };
    }
  }

  watchBrowser(browser) {
    for (const method of ['newContext', '_newContextForReuse']) {
      const original = browser[method];
      if (!original) continue;
      browser[method] = async (...args) => {
        const context = await original.apply(browser, args);
        this.watchContext(context);
        return context;
      };
    }
    browser.contexts().forEach((c) => this.watchContext(c));
  }

  watchContext(context) {
    if (done.has(context)) return;
    done.add(context);
    context.on('page', (page) => this.patch(page));
    context.pages().forEach((page) => this.patch(page));
  }

  /** All locators share one prototype, so this only has to happen once per process. */
  patch(page) {
    const recorder = this;
    const locatorProto = Object.getPrototypeOf(page.locator('html'));
    const pageProto = Object.getPrototypeOf(page);
    if (done.has(locatorProto)) return;
    done.add(locatorProto);
    const wrap = (proto, method, run) => {
      const original = proto[method];
      if (typeof original !== 'function') return;
      proto[method] = function (...args) {
        // expect() goes through many layers, so the default of 10 lines can miss the test itself.
        const limit = Error.stackTraceLimit;
        Error.stackTraceLimit = 60;
        const { stack } = new Error();
        Error.stackTraceLimit = limit;
        return run.call(this, () => original.apply(this, args), args, stack);
      };
    };
    for (const method of ACTIONS) {
      wrap(locatorProto, method, async function (go, args, stack) {
        await recorder.capture(this, method, callSite(stack), patience(args));
        return go();
      });
    }
    for (const method of PAGE_ACTIONS) {
      wrap(pageProto, method, async function (go, args, stack) {
        if (typeof args[0] === 'string') await recorder.capture(this.locator(args[0]), method, callSite(stack), patience(args));
        return go();
      });
    }
    // expect(locator).toBeVisible() and friends. Recorded after they pass, when the page is ready.
    wrap(locatorProto, '_expect', async function (go, args, stack) {
      const result = await go();
      await recorder.capture(this, 'expect', callSite(stack), 0);
      return result;
    });
  }

  /** Must never make a test fail: any problem in here is swallowed and the test goes on. */
  async capture(locator, action, site, wait) {
    const selector = locator._selector;
    const key = `${site ? `${site.file}:${site.line}` : '?'}|${selector}`;
    if (!selector || this.seen.has(key)) return;
    const page = locator.page();
    const quietly = page._wrapApiCall ? (fn) => page._wrapApiCall(fn, { internal: true }) : (fn) => fn();
    try {
      await quietly(async () => {
        const record = { selector, code: String(locator), action, site, test: this.testTitle(), browser: this.browser };
        const attr = page.getByTestId('x')._selector.match(/\[([^=]+)=/);
        record.testIdAttribute = attr ? attr[1] : 'data-testid';
        if (selector.includes('internal:control=enter-frame')) {
          record.skip = 'It looks inside an iframe, which domquake cannot copy yet';
        } else {
          const count = await locator.count();
          if (count === 0 && wait) await locator.first().waitFor({ state: 'attached', timeout: wait });
          else if (count !== 1) return; // lists and "is gone" checks are not about one element
          const frame = locator._frame || page.mainFrame();
          const snapshot = JSON.stringify(await frame.evaluate(takeSnapshot));
          record.snapshot = crypto.createHash('sha1').update(snapshot).digest('hex').slice(0, 16);
          const file = path.join(this.dir, `${record.snapshot}.json`);
          if (!fs.existsSync(file)) fs.writeFileSync(file, snapshot);
        }
        this.seen.add(key);
        fs.appendFileSync(this.out, JSON.stringify(record) + '\n');
      });
    } catch { /* page closed, navigation in progress, or element never came */ }
  }

  testTitle() {
    try {
      return this.playwright.test.info().titlePath.slice(1).join(' > ');
    } catch {
      return null;
    }
  }
}

module.exports = { Recorder, callSite };
