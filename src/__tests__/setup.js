/**
 * Test setup: provide the Obsidian globals that jsdom lacks.
 *
 * activeDocument: Obsidian injects this; in tests it is the same as document.
 *
 * createEl / createDiv / createSpan: Obsidian patches these onto HTMLElement.
 * Two behaviours matter for the tests to be faithful:
 *   1) they create the element and apply DomElementInfo (cls, text, attr, ...);
 *   2) they **append the element to the receiver** — production code written for
 *      Obsidian relies on that and does not call appendChild again.
 */
// @ts-expect-error - activeDocument is normally provided by Obsidian
// eslint-disable-next-line obsidianmd/no-global-this
globalThis.activeDocument = document;

/** Minimal DomElementInfo subset used by this plugin. */
function applyDomInfo(el, o) {
  if (o == null) return;
  if (typeof o === 'string') {
    el.className = o;
    return;
  }
  if (o.cls) el.className = Array.isArray(o.cls) ? o.cls.join(' ') : o.cls;
  if (o.text != null) el.textContent = o.text;
  if (o.attr) {
    for (const key of Object.keys(o.attr)) el.setAttribute(key, String(o.attr[key]));
  }
  if (o.title != null) el.title = o.title;
  if (o.type != null && 'type' in el) el.type = o.type;
  if (o.value != null && 'value' in el) el.value = o.value;
  if (o.placeholder != null && 'placeholder' in el) el.placeholder = o.placeholder;
}

function obsidianCreateEl(tag, o) {
  // Follow the receiver's own document so popout-style usage stays correct.
  const doc = this.ownerDocument || document;
  const el = doc.createElement(tag);
  applyDomInfo(el, o);
  this.appendChild(el);
  return el;
}

// eslint-disable-next-line obsidianmd/no-global-this
const htmlProto = globalThis.HTMLElement.prototype;
htmlProto.createEl = function (tag, o) { return obsidianCreateEl.call(this, tag, o); };
htmlProto.createDiv = function (o) { return obsidianCreateEl.call(this, 'div', o); };
htmlProto.createSpan = function (o) { return obsidianCreateEl.call(this, 'span', o); };
