# The studies

Each script opens public pages, makes a copy, and shakes locators on the copy. The websites change, so your numbers will differ a little from ours. All the results here were made with the first 16 quakes, before `reused-row` was added. That one only runs on lists with numbered rows. On the pages in `pages.txt` it applied to 3 of 5,213 links, buttons and fields, all of them numbered footnotes on Wikipedia.

| Script | Question | Results |
|---|---|---|
| `study.js` | Which locator style survives best? | [table.md](table.md) |
| `study.js` | Which page change breaks the most locators? | [by-quake.md](by-quake.md) |
| `shadow.js` | Is it different inside shadow DOM? | [shadow.md](shadow.md) |
| `pairs.js` | Do two changes at once break more than each one alone? | [pairs.json](pairs.json) |
| `same-text.js` | Does the wrong element carry the same text as the right one? | [same-text.json](same-text.json) |
| `list-labels.js` | What names an item in a list made of plain `<div>`s? | [list-labels.json](list-labels.json) |
| `placeholder-alt.js` | How do `getByPlaceholder` and `getByAltText` hold up? | [placeholder-alt.json](placeholder-alt.json) |

## Two changes at once

Mostly the failures just add up. We found one exception: when a button with a similar name appeared and the list was also reordered, `nth` sometimes survived each change alone but pointed at the wrong element after both.

| Run | Elements | Checks | Broke with both | Broke with either one alone |
|---|---|---|---|---|
| First, quoted in the article's comments | 147 | 64,496 | 44.5% | 44.6% |
| Second, saved in `pairs.json` | 147 | 65,266 | 43.8% | 44.0% |

## Placeholders and alt text

`getByPlaceholder` survived 98% of the changes and `getByAltText` 99%. Neither ever pointed at a different element. But when all the text on the page was replaced, 1 of 20 placeholders and none of the alt texts survived. The first run had 119 usable alt texts, the second had 120.

## Same text on the wrong element

If a test clicks the wrong button, would its text give that away? Usually, but not when both say the same thing. When `nth` pointed at the wrong element, the text was the same in 5% of the cases, and in 10% when the element was a button. An earlier run gave 5% and 13%; the button figures rest on about 140 cases.

Real tables can be much worse. In a list where every row has a "Remove" button, the text is always the same. Our figure also looks better than it should, because some changes add an element with made-up text, which is always easy to tell apart. Naming the row as well as the button solves it.

## Which change breaks the most

No single change stands far above the rest, but four lead: a new list item (60% of the locators it was tried on), a new neighbour (56%), a new order (51%) and a hidden mobile copy (48%). A new list item is also the most dangerous one: 53% of the locators quietly pointed at the wrong element.

These figures mix all locator styles, and many of the styles count positions, so they say more about counting than about good locators. For `getByRole` with a name the picture is different. Its one real weak spot is a similar name, such as "Save settings" next to "Save", which broke 92% of them.

## Naming an item in a list of divs

We looked at lists made of neighbours with the same tag and class, outside `<li>`, `<tr>` and `<nav>`. A label works if no other item in the list has it.

| Label | Run 1: 737 items in 98 lists | Run 2: 729 items in 97 lists |
|---|---|---|
| Nearest heading inside the item | 34% | 35% |
| First text | 83% | 82% |
| First text that the other items do not have | 90% | 90% |

This says whether a label tells the items apart at one moment. It does not say whether the label stays the same later: a price or a date can also be the first text that differs.
