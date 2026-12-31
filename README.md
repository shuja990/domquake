# domquake

**Shake your page and see which Playwright locators fall over.**

**[Try it in your browser](https://shuja990.github.io/domquake/)**, nothing to install.

Your tests pass today. Next week someone adds a banner, renames a CSS class or sorts a list differently, and ten tests go red. Or worse: they stay green while clicking the wrong button.

domquake finds those locators before that happens. It takes a copy of your page, makes 17 small changes that developers make all the time, and checks after each one whether your locator still finds the same element.

```text
$ npx domquake examples/shop.html ".card:nth-child(2) .btn"

   9/14  .card:nth-child(2) .btn
         lost  Design refresh       finds nothing
         many  New neighbour        matches 2 elements
         many  Similar name         matches 2 elements
         WRONG New order            points at a different element: <button> "Add to cart" next to "Earl Grey"
         WRONG One more item        points at a different element: <button> "Add to cart" next to "Assam"
         try   getByRole('article').filter({ hasText: 'Darjeeling' }).getByTestId('add-to-cart') survives 14/14
```

The **WRONG** lines matter most. After those changes the locator finds a different button and says nothing, so your test puts the wrong tea in the basket and may still pass.

![The report: each locator is a seismograph line, and spikes show what broke it](https://raw.githubusercontent.com/shuja990/domquake/main/docs/report.png)

## Shake your whole test suite

```bash
npm install -D domquake
```

Or the newest code from GitHub: `npm install -D github:shuja990/domquake`

Wrap your Playwright config:

```ts
// playwright.config.ts
import { defineConfig } from '@playwright/test';
import { withDomquake } from 'domquake';

export default withDomquake(defineConfig({
  // your config, unchanged
}));
```

Then ask for a shake:

```bash
DOMQUAKE=1 npx playwright test
```

On Windows PowerShell:

```powershell
$env:DOMQUAKE=1; npx playwright test
```

Your test files do not change. Page objects work. Without `DOMQUAKE` the wrapper does nothing at all.

When the tests finish, you get the weakest locators in the terminal and a full report in `domquake-report/index.html`. For each locator it shows the line of code, what breaks it, and a stronger locator to paste in. Every suggestion has been shaken too, so you see its score.

### Options

```ts
withDomquake(config, {
  failUnder: 80,       // fail the run if average survival is below 80%
  failOnWrong: true,   // fail the run if any locator can hit the wrong element
  quakes: ['wrap', 'new-item'],  // only run these
  outputFolder: 'domquake-report',
});
```

If you pass `--reporter` on the command line, Playwright ignores the reporters in the config. Add ours back: `--reporter=line,domquake/reporter`.

## Shake one locator

Once it is installed, from the terminal, on a URL or a local file:

```bash
npx domquake https://demo.playwright.dev/todomvc "getByPlaceholder('What needs to be done?')"
```

Or inside a test:

```ts
import { shake } from 'domquake';

const result = await shake(page.getByRole('button', { name: 'Save' }));
expect(result.wrong).toBe(0);
```

Or without installing anything, in the [playground](https://shuja990.github.io/domquake/):

[![The playground: click an element, shake the page, watch the locators](https://raw.githubusercontent.com/shuja990/domquake/main/docs/playground.png)](https://shuja990.github.io/domquake/)

## The quakes

One rule decides what counts as a fair change: **a person who could find the element before can still find it after.** If a person can, a good locator should too.

| Name | What happens |
|---|---|
| `restyle` | **Design refresh.** Every CSS class gets a new name, for example after moving to a new design system. |
| `rebuild` | **New build.** Machine made classes and ids (css-1x9f2k, :r3:, mui-41) change on the next build or render. |
| `wrap` | **Extra wrapper.** Someone puts a `<div>` around the element to fix spacing or add a tooltip. |
| `shell` | **New page layout.** The whole page moves inside a new layout container. |
| `retag` | **Tag cleanup.** Plain `<div>` and `<span>` tags around the element are swapped for other plain tags. |
| `banner` | **Banner on top.** A cookie notice or announcement bar appears at the top of the page. |
| `widget` | **Chat widget.** A help or chat button is added at the very end of the page. |
| `sibling` | **New neighbour.** A new element of the same kind is added just before this one. |
| `similar` | **Similar name.** Something with a longer, similar name appears next to it: "Save" gets company from "Save settings". |
| `reorder` | **New order.** The same things are shown in a different order. |
| `reused-row` | **Reused row.** The list keeps its rows and puts other data in them, as long scrolling lists do. An id like `row-3` now belongs to someone else. Only runs when the rows have such numbers. |
| `new-item` | **One more item.** The list or table this belongs to gets a new entry at the top, as real data does. |
| `hidden-copy` | **Hidden mobile copy.** The header, menu or sidebar is rendered twice: once for desktop, once hidden for mobile. |
| `icon` | **Icon added.** The text gets an icon next to it, so it moves into its own `<span>`. |
| `recase` | **Different capitals.** Copy style changes from "Sign In" to "Sign in", or the other way round. |
| `reword` | **Small wording change.** A word is added to the label: "Sign in" becomes "Sign in now", "Email" becomes "Email (required)". |
| `move-urls` | **New URL scheme.** Links and assets move under a new path, such as /en/login in place of /login. |
| `translate` | **Other language.** The page is shown in another language. Off by default, since many teams test one language only. |

## Which locators survive best?

This study picked 855 random links, buttons and fields on 37 public websites, wrote each locator style for them, and shook the results 60,443 times.

**Locators that count positions can silently hit the wrong element. Named ones never did.**

| Locator style | Survives | Never broke | Can hit wrong element | All text replaced | Unique to begin with | Locators |
|---|---|---|---|---|---|---|
| Element id | 99% | 93% | 0% | 100% | 100% | 70 |
| getByRole with name | 93% | 8% | 0% | 3% | 70% | 520 |
| getByLabel | 92% | 0% | 0% | 5% | 81% | 43 |
| getByText | 90% | 0% | 0% | 3% | 58% | 273 |
| getByRole with exact name | 86% | 2% | 0% | 3% | 75% | 555 |
| XPath by exact text | 77% | 0% | 0% | 3% | 64% | 297 |
| Tag and position (nth) | 73% | 0% | 100% | 100% | 100% | 855 |
| CSS class | 72% | 0% | 0% | 100% | 100% | 79 |
| CSS path from devtools | 65% | 8% | 91% | 100% | >99% | 852 |
| Absolute XPath | 53% | 0% | 79% | 100% | 100% | 855 |

Read this fairly:

- **The quakes were chosen by the author of this tool.** None of the default ones replaces the words on the element. That is why "All text replaced" has its own column. If your labels change often or you test many languages, test ids are the safer choice.
- **These changes are simulated.** The table shows what would break, not how often it happens in real life.
- **Not every element has an id or a useful class.** The last column shows how many locators of each style there were.
- **Unique to begin with** matters too. About 3 times in 10, `getByRole` with a name matched more than one element, and needed to be narrowed to a row or a section first.
- `getByTestId` is not in the table because too few of these sites had test ids.

Run it yourself with `npm run study`. The websites change, so your numbers will differ a little.

### Inside shadow DOM

A second study compared 240 elements inside open shadow roots with 223 ordinary ones, on 18 sites built with web components ([full table](https://github.com/shuja990/domquake/blob/main/study/shadow.md)). `getByRole` with a name survived 93% of the changes in both places. Absolute XPath could not reach a single element inside, and a CSS path copied from devtools found the right one only 20% of the time. Run it with `node study/shadow.js`.

There are two smaller studies as well, on two changes at once and on placeholders and alt text. See [all the studies](https://github.com/shuja990/domquake/blob/main/study/README.md).

## A lint rule to go with it

Counting is fine in a test about sort order. It is risky when an action follows, as in `.nth(3).click()`. This [ESLint](https://eslint.org) rule flags only the risky kind. The idea came from pietrzakadrian, in the comments on [the article](https://dev.to/shuja990/i-shook-37-websites-to-see-which-playwright-locators-break-4nd2).

```js
// eslint.config.mjs
export default [{
  files: ['tests/**/*.{js,mjs}'], // for .ts files, set up typescript-eslint first
  rules: {
    'no-restricted-syntax': ['error', {
      selector: "CallExpression[callee.property.name=/^(click|dblclick|tap|fill|press|pressSequentially|check|uncheck|setChecked|selectOption|setInputFiles|hover|dragTo|clear)$/] > MemberExpression.callee CallExpression[callee.property.name=/^(nth|first|last)$/]",
      message: 'Do not act on a counted element. Say what it belongs to instead.',
    }],
  },
}];
```

It misses two cases: a locator that is saved in a variable and clicked later, and counting inside a selector, like `tr:nth-child(3)`. domquake finds both. If you want to forbid all counting, `eslint-plugin-playwright` has a rule for that: `no-nth-methods`.

## How it works

1. While your tests run, domquake notes each locator just before it is used and copies the page as plain data.
2. When the tests are done, it rebuilds each copy in an empty browser page with scripts off and the network blocked.
3. It applies one quake, asks Playwright what the locator finds now, compares that with the original element, and puts the page back. Then the next quake.

Your app and your data are never touched. Values in password and hidden fields are not copied, and neither is text typed into fields. The rest of the visible page is, into a `.domquake` folder that is deleted after the run. The report contains short pieces of page text, so treat it like a screenshot.

## Good to know

- **A broken quake is not always a mistake.** If a test is about sort order, `.first()` is right, and it should break when the order changes.
- **Test ids are treated as a promise.** domquake never renames `data-testid` or ids that a person wrote, only the ones that look machine made. The one exception is a number that counts rows, like `row-3`: it stays in place while the data moves.
- **Not covered yet:** elements inside iframes, closed shadow roots, and text that comes from CSS (`::before`). Locators that match several elements on purpose, such as `toHaveCount(3)`, are left out.
- **It tests locators, not timing.** Flaky waits are a different problem.
- Tested with Playwright 1.40, 1.63 and 1.66 on Chromium. It reads a few Playwright internals, so please report any version that does not work.

## Related work

Tools that repair locators after they break are often called self healing. domquake is the other half: it finds weak locators before they break. The idea of measuring locator robustness comes from research such as [ROBULA+](https://doi.org/10.1002/smr.1771) and [Similo](https://arxiv.org/abs/2208.00677).

## Contributing

New quakes are very welcome. See [CONTRIBUTING.md](https://github.com/shuja990/domquake/blob/main/CONTRIBUTING.md).

MIT licence. The playground includes [ivya](https://github.com/vitest-dev/ivya) (MIT), a fork of Playwright's locator engine.
