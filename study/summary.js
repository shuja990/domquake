'use strict';
const fs = require('fs');
const path = require('path');
const { pages, rows } = JSON.parse(fs.readFileSync(path.join(__dirname, 'results.json'), 'utf8'));
const by = {};
for (const r of rows) {
  const s = (by[r.style] ||= { style: r.style, tried: 0, unique: 0, ran: 0, ok: 0, wrong: 0, wrongLocators: 0, perfect: 0, textRan: 0, textOk: 0 });
  s.tried++;
  if (r.state !== 'ok') continue;
  s.unique++;
  const { translate, ...rest } = r.results; // reported in its own column
  if (translate) { s.textRan++; if (translate === 'ok') s.textOk++; }
  const v = Object.values(rest);
  s.ran += v.length;
  s.ok += v.filter((x) => x === 'ok').length;
  s.wrong += v.filter((x) => x === 'wrong').length;
  if (v.includes('wrong')) s.wrongLocators++;
  if (v.every((x) => x === 'ok')) s.perfect++;
}
const pct = (a, b) => { if (!b) return '-'; const p = (a / b) * 100; return p > 99.5 && p < 100 ? '>99%' : p > 0 && p < 0.5 ? '<1%' : `${Math.round(p)}%`; };
const table = Object.values(by).filter((s) => s.unique >= 20).sort((a, b) => b.ok / b.ran - a.ok / a.ran);
const num = (a, b) => (b ? (a / b) * 100 : 0);
fs.writeFileSync(path.join(__dirname, 'summary.json'), JSON.stringify({
  made: JSON.parse(fs.readFileSync(path.join(__dirname, 'results.json'), 'utf8')).made,
  pages: pages.length, elements: pages.reduce((n, p) => n + p.elements, 0), locators: table.reduce((n, s) => n + s.unique, 0), shakes: table.reduce((n, s) => n + s.ran, 0),
  styles: table.map((s) => ({ style: s.style, locators: s.unique, survives: +num(s.ok, s.ran).toFixed(1), survivesText: pct(s.ok, s.ran), text: +num(s.textOk, s.textRan).toFixed(1), textText: pct(s.textOk, s.textRan), wrong: pct(s.wrongLocators, s.unique) })),
}, null, 1));
console.log(`\n${pages.length} pages, ${pages.reduce((n, p) => n + p.elements, 0)} elements, ${table.reduce((n, s) => n + s.unique, 0)} locators, ${table.reduce((n, s) => n + s.ran, 0)} shakes\n`);
console.log('| Locator style | Survives | Never broke | Can hit wrong element | All text replaced | Unique to begin with | Locators |\n|---|---|---|---|---|---|---|');
for (const s of table) console.log(`| ${s.style} | ${pct(s.ok, s.ran)} | ${pct(s.perfect, s.unique)} | ${pct(s.wrongLocators, s.unique)} | ${pct(s.textOk, s.textRan)} | ${pct(s.unique, s.tried)} | ${s.unique} |`);

// The same results, seen from the other side: which change breaks the most locators?
const named = 'getByRole with name';
const quakes = {};
const kept = new Set(table.map((s) => s.style));
for (const r of rows.filter((x) => x.state === 'ok' && kept.has(x.style))) {
  for (const [id, verdict] of Object.entries(r.results)) {
    if (id === 'translate') continue;
    const q = (quakes[id] ||= { id, ran: 0, broke: 0, wrong: 0, namedRan: 0, namedBroke: 0 });
    q.ran++;
    if (verdict !== 'ok') q.broke++;
    if (verdict === 'wrong') q.wrong++;
    if (r.style === named) { q.namedRan++; if (verdict !== 'ok') q.namedBroke++; }
  }
}
const lines = [`| Quake | Broke | Hit the wrong element | Broke ${named} | Locators tried |`, '|---|---|---|---|---|',
  ...Object.values(quakes).sort((a, b) => b.broke / b.ran - a.broke / a.ran).map((q) => `| \`${q.id}\` | ${pct(q.broke, q.ran)} | ${pct(q.wrong, q.ran)} | ${pct(q.namedBroke, q.namedRan)} | ${q.ran} |`)];
fs.writeFileSync(path.join(__dirname, 'by-quake.md'), `${lines.join('\n')}\n`);
console.log(`\n${lines.join('\n')}`);
