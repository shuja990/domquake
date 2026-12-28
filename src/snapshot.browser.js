/**
 * Runs in the page under test. Copies the page into plain data without changing it.
 *
 * The copy has no scripts and no stylesheets. Whether something is hidden is worked out
 * here, by the real browser with the real CSS, and stored on the element itself. That way
 * a quake that renames classes cannot accidentally reveal a hidden menu.
 */
function takeSnapshot() {
  if (!document.body) throw new Error('The page has no body yet');
  const SKIP = new Set(['script', 'style', 'noscript', 'link', 'meta', 'base', 'template']);
  const HTML = 'http://www.w3.org/1999/xhtml';
  const view = document.defaultView;

  function visit(node, parentVisibility) {
    if (node.nodeType === 3) return node.data;
    if (node.nodeType !== 1 || SKIP.has(node.localName)) return null;
    const attrs = {};
    for (const a of node.attributes) attrs[a.name] = a.value;
    const tag = node.localName;

    // State that lives in properties, not attributes.
    if (tag === 'input') {
      if (node.type === 'checkbox' || node.type === 'radio') {
        if (node.checked) attrs.checked = ''; else delete attrs.checked;
      }
      if (node.type === 'password' || node.type === 'hidden') delete attrs.value; // never copy secrets
    }
    if (tag === 'option') {
      if (node.selected) attrs.selected = ''; else delete attrs.selected;
    }
    if (tag === 'iframe') delete attrs.srcdoc;

    const css = view.getComputedStyle(node);
    let extra = '';
    if (css.display === 'none') extra += ';display:none !important';
    else if (node.hasAttribute('hidden') || node.hasAttribute('popover') || tag === 'dialog') extra += ';display:block !important';
    const visibility = css.visibility || 'visible';
    if (visibility !== parentVisibility) extra += `;visibility:${visibility} !important`;
    if (extra) attrs.style = (attrs.style || '') + extra;

    const kids = (list) => {
      const out = [];
      for (const c of list) {
        const v = visit(c, visibility);
        if (v !== null) out.push(v);
      }
      return out;
    };
    const copy = { t: tag, a: attrs, c: tag === 'textarea' ? [] : kids(node.childNodes) };
    if (node.namespaceURI !== HTML) copy.n = node.namespaceURI;
    if (node.shadowRoot) copy.s = kids(node.shadowRoot.childNodes);
    return copy;
  }

  const attrsOf = (el) => Object.fromEntries([...el.attributes].map((a) => [a.name, a.value]));
  return { url: location.href, title: document.title, html: attrsOf(document.documentElement), body: visit(document.body, 'visible') };
}

/** Runs in the empty lab page. Rebuilds the copied page there. */
function restoreSnapshot(snap) {
  const setAll = (el, attrs) => {
    for (const [k, v] of Object.entries(attrs)) {
      try { el.setAttribute(k, v); } catch { /* names like "[x]" that only the HTML parser accepts */ }
    }
  };
  const build = (v) => {
    if (typeof v === 'string') return document.createTextNode(v);
    const el = v.n ? document.createElementNS(v.n, v.t) : document.createElement(v.t);
    setAll(el, v.a);
    for (const c of v.c) el.appendChild(build(c));
    if (v.s) {
      try {
        const root = el.attachShadow({ mode: 'open' });
        for (const c of v.s) root.appendChild(build(c));
      } catch { /* this tag cannot host a shadow root */ }
    }
    return el;
  };
  const clear = (el) => { for (const a of [...el.attributes]) el.removeAttribute(a.name); };
  clear(document.documentElement);
  setAll(document.documentElement, snap.html);
  document.documentElement.replaceChild(build(snap.body), document.body);
}

if (typeof module !== 'undefined') module.exports = { takeSnapshot, restoreSnapshot };
