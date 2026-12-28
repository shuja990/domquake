'use strict';
const fs = require('fs');
const path = require('path');
const { quakeList } = require('./quakes.js');

const TEMPLATE = path.join(__dirname, 'report.html');

/** Writes index.html (one self contained file) and results.json. */
function writeReport(folder, results, summary) {
  const clean = results.map(({ snapshot, selector, browser, testIdAttribute, skip, ...r }) => ({
    ...r,
    site: r.site ? { ...r.site, file: path.relative(process.cwd(), r.site.file).split(path.sep).join('/') } : null,
  }));
  const data = { made: new Date().toISOString(), summary, quakes: quakeList(), results: clean };
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'results.json'), JSON.stringify(data, null, 2));
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  fs.writeFileSync(path.join(folder, 'index.html'), fs.readFileSync(TEMPLATE, 'utf8').replace('"__DATA__"', () => json));
}

module.exports = { writeReport };
