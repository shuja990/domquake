/**
 * Reads Playwright locator code without running it, and turns it into the selector string that
 * Playwright's own engine understands. Supports what people use: getBy*, locator, filter, first,
 * last, nth, and, or.
 */
function parseLocator(text) {
  let i = 0;
  const src = text.trim();
  const fail = (what) => { throw new Error(`${what} at character ${i + 1}`); };
  const space = () => { while (/\s/.test(src[i] || '')) i++; };
  const eat = (ch) => { space(); if (src[i] !== ch) fail(`Expected ${ch}`); i++; };
  const peek = () => { space(); return src[i]; };

  function string() {
    const q = src[i++];
    let out = '';
    while (i < src.length && src[i] !== q) {
      if (src[i] === '\\') { i++; out += { n: '\n', t: '\t' }[src[i]] || src[i]; } else out += src[i];
      i++;
    }
    if (src[i] !== q) fail('Text is missing its closing quote');
    i++;
    return out;
  }
  function regex() {
    const start = ++i;
    let inClass = false;
    while (i < src.length && (inClass || src[i] !== '/')) {
      if (src[i] === '\\') i++;
      else if (src[i] === '[') inClass = true;
      else if (src[i] === ']') inClass = false;
      i++;
    }
    const body = src.slice(start, i++);
    const flags = src.slice(i).match(/^[a-z]*/)[0];
    i += flags.length;
    return new RegExp(body, flags);
  }
  function value() {
    const ch = peek();
    if (ch === '\'' || ch === '"' || ch === '`') return string();
    if (ch === '/') return regex();
    if (ch === '{') return object();
    const word = src.slice(i).match(/^-?\d+|^[A-Za-z]\w*/);
    if (!word) fail('Did not understand this');
    if (/^-?\d/.test(word[0])) { i += word[0].length; return Number(word[0]); }
    if (word[0] === 'true' || word[0] === 'false') { i += word[0].length; return word[0] === 'true'; }
    return { selector: chain() };
  }
  function object() {
    eat('{');
    const out = {};
    while (peek() !== '}') {
      const key = src.slice(i).match(/^['"]?(\w+)['"]?/);
      if (!key) fail('Expected an option name');
      i += key[0].length;
      eat(':');
      out[key[1]] = value();
      if (peek() === ',') i++;
    }
    i++;
    return out;
  }
  const textBody = (t, exact) => (t instanceof RegExp ? String(t) : JSON.stringify(t) + (exact ? 's' : 'i'));
  const raw = (s) => (typeof s === 'string' ? s : s.selector);

  function step(name, a) {
    const o = a[1] || {};
    switch (name) {
      case 'getByRole': return ivya.getByRoleSelector(a[0], o);
      case 'getByText': return ivya.getByTextSelector(a[0], o);
      case 'getByLabel': return ivya.getByLabelSelector(a[0], o);
      case 'getByPlaceholder': return ivya.getByPlaceholderSelector(a[0], o);
      case 'getByAltText': return ivya.getByAltTextSelector(a[0], o);
      case 'getByTitle': return ivya.getByTitleSelector(a[0], o);
      case 'getByTestId': return ivya.getByTestIdSelector('data-testid', a[0]);
      case 'locator': return [raw(a[0]), ...filters(o)].join(' >> ');
      case 'filter': return filters(a[0] || {}).join(' >> ');
      case 'first': return 'nth=0';
      case 'last': return 'nth=-1';
      case 'nth': return `nth=${a[0]}`;
      case 'and': return `internal:and=${JSON.stringify(raw(a[0]))}`;
      case 'or': return `internal:or=${JSON.stringify(raw(a[0]))}`;
      default: throw new Error(`${name}() is not a locator method this page knows`);
    }
  }
  function filters(o) {
    const out = [];
    if (o.hasText !== undefined) out.push(`internal:has-text=${textBody(o.hasText)}`);
    if (o.hasNotText !== undefined) out.push(`internal:has-not-text=${textBody(o.hasNotText)}`);
    if (o.has) out.push(`internal:has=${JSON.stringify(raw(o.has))}`);
    if (o.hasNot) out.push(`internal:has-not=${JSON.stringify(raw(o.hasNot))}`);
    if (o.visible !== undefined) out.push(`visible=${o.visible}`);
    return out;
  }
  function chain() {
    const parts = [];
    space();
    if (/^page\s*\./.test(src.slice(i))) i = src.indexOf('.', i) + 1;
    for (;;) {
      space();
      const name = src.slice(i).match(/^\w+/);
      if (!name) fail('Expected a method name');
      i += name[0].length;
      eat('(');
      const args = [];
      while (peek() !== ')') {
        args.push(value());
        if (peek() === ',') i++;
        else if (peek() !== ')') fail('Expected , or )');
      }
      i++;
      parts.push(step(name[0], args));
      if (peek() !== '.') break;
      i++;
    }
    return parts.join(' >> ');
  }

  if (!src) throw new Error('Type a locator first');
  if (!/^(page\s*\.\s*)?(getBy\w+|locator)\s*\(/.test(src)) return src; // plain CSS or XPath
  const selector = chain();
  space();
  if (src[i] === ';') i++;
  space();
  if (i < src.length) fail('Unexpected text');
  return selector;
}
