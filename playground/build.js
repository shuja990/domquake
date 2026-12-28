'use strict';
/** Puts the playground together in site/. No bundling: it copies files and fills in the study numbers. */
const fs = require('fs');
const path = require('path');
const here = __dirname;
const out = path.join(here, '../site');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'vendor'), { recursive: true });
for (const f of ['stage.html', 'stage.js', 'locator.js', 'samples.js', 'vendor/ivya.js', 'vendor/ivya-LICENSE.txt']) fs.copyFileSync(path.join(here, f), path.join(out, f));
fs.copyFileSync(path.join(here, '../src/quakes.browser.js'), path.join(out, 'quakes.browser.js'));
const study = JSON.stringify(JSON.parse(fs.readFileSync(path.join(here, '../study/summary.json'), 'utf8')));
fs.writeFileSync(path.join(out, 'index.html'), fs.readFileSync(path.join(here, 'index.html'), 'utf8').replace('"__STUDY__"', () => study));
console.log('Playground written to site/. Open it with: npx http-server site');
