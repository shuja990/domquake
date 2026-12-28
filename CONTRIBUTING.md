# Contributing

```bash
npm install
npx playwright install chromium
npm test
```

## Adding a quake

Quakes live in `src/quakes.browser.js`. Each one is a small object:

```js
{
  id: 'banner',
  group: 'Neighbours',
  title: 'Banner on top',
  why: 'A cookie notice or announcement bar appears at the top of the page.',
  run(target) {
    // Change the page with insert, move, wrap, retag, setAttr or setText.
    // Return a short sentence on what changed, or false if it does not apply here.
  },
}
```

Three rules:

1. **Be fair.** A person who could find the element before must still find it after. No developer puts a checkbox inside another checkbox's label, so a quake must not either.
2. **Use the helpers for every change.** They write down how to undo it. A test checks that each quake can be undone exactly on every element of a sample page.
3. **Add cases** to `test/quakes.test.js`: one locator that should break and one that should hold.

Then run `npm run study`. If a good locator style suddenly drops, the quake is probably unfair.

## Layout

| Path | What it does |
|---|---|
| `src/quakes.browser.js` | The quakes, the judge and the suggestions. Runs in the browser, no dependencies |
| `src/snapshot.browser.js` | Copies a page and rebuilds it |
| `src/lab.js` | The safe page where shaking happens |
| `src/record.js` | Notes the locators your tests use |
| `src/reporter.js`, `src/report.html` | Results in the terminal and in the browser |
| `playground/` | The web playground. `npm run site` puts it together in `site/` |
| `study/` | The comparison of locator styles on public websites |
