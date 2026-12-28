'use strict';
const path = require('path');

const useColor = () => !process.env.NO_COLOR && (process.env.FORCE_COLOR ? process.env.FORCE_COLOR !== '0' : process.stdout.isTTY);
const paint = (code) => (s) => (useColor() ? `\u001b[${code}m${s}\u001b[0m` : String(s));
const c = { red: paint(31), green: paint(32), yellow: paint(33), dim: paint(2), bold: paint(1), cyan: paint(36) };
const tone = (percent) => (percent >= 90 ? c.green : percent >= 60 ? c.yellow : c.red);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const place = (site) => (site ? `${path.relative(process.cwd(), site.file)}:${site.line}` : '');

/** One locator with everything that broke it. */
function printLocator(r, titles, log = console.log) {
  if (r.status === 'skipped') {
    log(`  ${c.dim('skipped')}  ${r.code}\n           ${c.dim(r.reason)}`);
    return;
  }
  log(`  ${tone(r.percent)(`${String(r.survived).padStart(2)}/${String(r.shaken).padEnd(2)}`)}  ${c.bold(r.code)}${r.site ? `  ${c.dim(place(r.site))}` : ''}`);
  for (const q of r.results.filter((x) => !['ok', 'skipped'].includes(x.verdict))) {
    const mark = q.verdict === 'wrong' ? c.red('WRONG') : c.yellow(q.verdict === 'lost' ? 'lost ' : 'many ');
    log(`         ${mark} ${titles[q.id].padEnd(20)} ${c.dim(q.detail)}`);
  }
  if (r.better) log(`         ${c.green('try  ')} ${r.better.code} ${c.dim(`survives ${r.better.survived}/${r.better.shaken}`)}`);
}

function printSummary(results, summary, titles, { limit = 8, log = console.log } = {}) {
  const broken = results.filter((r) => r.status === 'shaken' && r.broken).sort((a, b) => b.wrong - a.wrong || a.percent - b.percent);
  log('');
  log(c.bold(`domquake shook ${plural(summary.locators, 'locator')}. They survived ${tone(summary.percent)(`${summary.percent}%`)} of the page changes.`));
  if (!summary.locators) {
    log(c.dim('  No locators were recorded. Did the tests run, and did they use the page fixture?'));
    return;
  }
  log(`  ${c.green(summary.unbroken)} never broke, ${c.yellow(broken.length)} broke at least once, ${c.red(summary.wrong)} silently pointed at the wrong element.`);
  if (summary.skipped) log(c.dim(`  ${plural(summary.skipped, 'locator')} could not be shaken. The report says why.`));
  if (broken.length) {
    log(`\n${c.bold(broken.length > limit ? `Weakest ${limit}` : 'Weakest first')}`);
    broken.slice(0, limit).forEach((r) => printLocator(r, titles, log));
  }
}

module.exports = { printLocator, printSummary, c, place, plural };
