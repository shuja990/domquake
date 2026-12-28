'use strict';
const fs = require('fs');
const path = require('path');
const { readRecords, shakeRecords, summarise } = require('./run.js');
const { printSummary, c } = require('./print.js');
const { writeReport } = require('./report.js');
const { quakeList } = require('./quakes.js');

/** Playwright reporter: when the tests are done, shake every locator they used. */
class DomquakeReporter {
  constructor(options = {}) {
    this.options = options;
    this.dir = process.env.DOMQUAKE_DIR || path.resolve(process.cwd(), '.domquake');
  }

  printsToStdio() { return false; }

  onBegin(config) {
    this.workers = Math.max(1, Math.min(config.workers || 4, 8));
    fs.rmSync(this.dir, { recursive: true, force: true });
    // Playwright's own folder rules: relative paths start at the config file.
    this.root = config.configFile ? path.dirname(config.configFile) : process.cwd();
  }

  async onEnd() {
    const records = readRecords(this.dir);
    if (records.length) console.log(c.dim(`\ndomquake is shaking ${records.length} locators...`));
    const { findPlaywright } = require('./index.js');
    const results = await shakeRecords({ dir: this.dir, records, playwright: findPlaywright(), options: this.options, workers: this.workers });
    const summary = summarise(results);
    printSummary(results, summary, Object.fromEntries(quakeList().map((q) => [q.id, q.title])));
    fs.rmSync(this.dir, { recursive: true, force: true });
    if (!results.length) return undefined;

    const folder = path.resolve(this.root, this.options.outputFolder || 'domquake-report');
    writeReport(folder, results, summary);
    console.log(`\nFull report: ${c.cyan(path.relative(process.cwd(), path.join(folder, 'index.html')))}`);

    const { failUnder, failOnWrong } = this.options;
    if (failUnder && summary.percent < failUnder) {
      console.log(c.red(`Failing the run: ${summary.percent}% is below failUnder (${failUnder}%).`));
      return { status: 'failed' };
    }
    if (failOnWrong && summary.wrong) {
      console.log(c.red(`Failing the run: ${summary.wrong} locators can silently point at the wrong element.`));
      return { status: 'failed' };
    }
    return undefined;
  }
}

module.exports = DomquakeReporter;
