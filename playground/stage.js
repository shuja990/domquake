/**
 * Runs inside the preview frame. The page on show IS the document, so locators see it exactly as
 * they would in a test. Talks to the main page with messages only.
 */
{
  const dq = installDomquake();
  const engine = ivya.Ivya.create({ browser: 'chromium', testIdAttribute: 'data-testid' });
  const find = (code) => engine.queryLocatorSelectorAll(parseLocator(code));
  const quote = (v) => `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  const code = (chain) => chain.map(([m, ...args]) => `${m}(${args.map((a) => (typeof a === 'object' ? `{ ${Object.entries(a).map(([k, v]) => `${k}: ${typeof v === 'string' ? quote(v) : v}`).join(', ')} }` : quote(a))).join(', ')})`).join('.');
  const send = (msg) => parent.postMessage({ domquake: true, ...msg }, '*');

  // The frame around the chosen element lives outside <body>, so no locator can meet it.
  const ring = document.createElement('dq-ring');
  ring.style.cssText = 'all:initial;position:absolute;pointer-events:none;border:3px solid #d3122a;z-index:2147483647;display:none';
  document.documentElement.append(ring);
  const place = () => {
    const t = dq.target;
    const box = t && t.isConnected && t.getBoundingClientRect();
    if (!box || !box.width) { ring.style.display = 'none'; return; }
    Object.assign(ring.style, { display: 'block', left: `${box.left + scrollX - 5}px`, top: `${box.top + scrollY - 5}px`, width: `${box.width + 4}px`, height: `${box.height + 4}px` });
  };
  addEventListener('resize', place);
  // Scrolls this frame only. scrollIntoView would also move the page around it.
  const reveal = () => {
    const box = dq.target && dq.target.getBoundingClientRect();
    if (box && (box.top < 40 || box.bottom > innerHeight - 40)) scrollTo(0, box.top + scrollY - innerHeight / 2);
  };

  function load(html) {
    dq.undo();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script,iframe,object,embed,link,meta,base').forEach((e) => e.remove());
    for (const el of doc.querySelectorAll('*')) for (const a of [...el.attributes]) if (/^on/i.test(a.name)) el.removeAttribute(a.name);
    document.head.querySelectorAll('style').forEach((s) => s.remove());
    doc.querySelectorAll('style').forEach((s) => document.head.append(s));
    for (const a of [...document.body.attributes]) document.body.removeAttribute(a.name);
    for (const a of doc.body.attributes) document.body.setAttribute(a.name, a.value);
    document.body.replaceChildren(...doc.body.childNodes);
    // Keep hidden things hidden after a quake renames the classes that hide them.
    for (const el of document.body.querySelectorAll('*')) {
      if (getComputedStyle(el).display === 'none') el.style.setProperty('display', 'none', 'important');
    }
    const first = document.querySelector('[data-start]') || document.querySelector('button,a[href],input');
    if (first) first.removeAttribute('data-start');
    if (first) pick(first); else send({ type: 'empty' });
  }

  /** Ways to write a locator for this element: first the good habits, then the common shortcuts. */
  function suggest(t) {
    const good = [];
    for (const chain of dq.candidates('data-testid')) {
      const text = code(chain);
      try { const m = find(text); if (m.length === 1 && m[0] === t) good.push(text); } catch { /* skip */ }
      if (good.length === 3) break;
    }
    const nth = (el) => [...el.parentElement.children].filter((s) => s.localName === el.localName);
    const abs = (el) => (el === document.documentElement ? '/html' : `${abs(el.parentElement)}/${el.localName}${nth(el).length > 1 ? `[${nth(el).indexOf(el) + 1}]` : ''}`);
    const css = (el, depth = 0) => (el === document.body ? 'body' : `${depth < 3 && el.parentElement !== document.body ? css(el.parentElement, depth + 1) + ' > ' : ''}${el.localName}:nth-child(${[...el.parentElement.children].indexOf(el) + 1})`);
    const quick = [];
    const role = dq.candidates('data-testid').map((c) => c[c.length - 1]).find((c) => c[0] === 'getByRole');
    if (role) quick.push(`getByRole(${quote(role[1])}).nth(${find(`getByRole(${quote(role[1])})`).indexOf(t)})`);
    const cls = (t.getAttribute('class') || '').split(/\s+/).filter(Boolean).map((c) => '.' + CSS.escape(c));
    if (cls.length) {
      const all = [...document.querySelectorAll(cls[0])];
      quick.push(all.length > 1 ? `locator('${cls[0]}').nth(${all.indexOf(t)})` : `locator('${cls[0]}')`);
    }
    const id = t.getAttribute('id');
    if (id) quick.push(`locator(${quote('#' + CSS.escape(id))})`);
    quick.push(`locator('${css(t)}')`, `locator('xpath=${abs(t)}')`);
    return [...new Set([...good, ...quick])].filter((c) => { try { const m = find(c); return m.length === 1 && m[0] === t; } catch { return false; } });
  }

  function pick(t) {
    dq.setTarget(t);
    reveal();
    place();
    send({ type: 'picked', what: dq.describe(t), locators: suggest(t) });
  }

  function shake(locators) {
    const lanes = locators.map((c) => {
      try {
        const m = find(c);
        if (m.length === 0) return { code: c, error: 'Finds nothing on this page' };
        if (m.length > 1) return { code: c, error: `Matches ${m.length} elements. Playwright would refuse to click` };
        if (m[0] !== dq.target) return { code: c, error: `Finds ${dq.describe(m[0])}, not the element you picked` };
        return { code: c, results: [] };
      } catch (e) { return { code: c, error: e.message.split('\n')[0] }; }
    });
    for (const q of dq.list().filter((x) => !x.optional)) {
      const o = dq.apply(q.id);
      for (const lane of lanes) {
        if (lane.error) continue;
        lane.results.push(o.applied ? { id: q.id, note: o.note, ...dq.judge(find(lane.code)) } : { id: q.id, verdict: 'skipped' });
      }
    }
    dq.undo();
    place();
    send({ type: 'shaken', lanes });
  }

  document.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    dq.undo();
    const t = e.target.closest('button,a,input,select,textarea,label,[role],h1,h2,h3,h4,td,th,li,img,p,span') || e.target;
    if (t !== document.body && t !== document.documentElement) pick(t);
  }, true);
  document.addEventListener('submit', (e) => e.preventDefault(), true);

  addEventListener('message', (e) => {
    if (e.source !== parent || !e.data) return;
    const m = e.data;
    if (m.type === 'hello' && document.body) send({ type: 'ready', quakes: dq.list() });
    if (m.type === 'load') load(m.html);
    if (m.type === 'shake') { dq.undo(); shake(m.locators); }
    if (m.type === 'show') {
      const o = m.quake ? dq.apply(m.quake) : (dq.undo(), { applied: false });
      reveal();
      place();
      if (o.applied && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        document.documentElement.animate([0, -7, 6, -5, 4, -2, 0].map((x) => ({ transform: `translate(${x}px,${-x / 2}px)` })), { duration: 380 });
      }
      send({ type: 'shown', quake: m.quake, ...o });
    }
  });
  addEventListener('DOMContentLoaded', () => send({ type: 'ready', quakes: dq.list() }));
}
