"use strict";
const fs = require("fs");
const vm = require("vm");
const path = require("path");
const FILE = path.join(__dirname, "..", "hugo.toml.html");
const html = fs.readFileSync(FILE, "utf8");
const mDef = html.match(/<script id="defaultToml" type="text\/plain">([\s\S]*?)<\/script>/);
const scripts = html.match(/<script>([\s\S]*?)<\/script>/g) || [];
const mainScript = scripts[scripts.length - 1].replace(/^<script>/, "").replace(/<\/script>$/, "");
class ClassList {
  constructor(el) { this.el = el; }
  _s() { return new Set((this.el._cls || "").split(/\s+/).filter(Boolean)); }
  _w(set) { this.el._cls = Array.from(set).join(" "); }
  add() { const s = this._s(); for (const c of arguments) s.add(c); this._w(s); }
  remove() { const s = this._s(); for (const c of arguments) s.delete(c); this._w(s); }
  contains(c) { return this._s().has(c); }
}
class El {
  constructor(tag, id) {
    this.tagName = String(tag).toUpperCase();
    this.id = id || "";
    this.children = [];
    this._cls = "";
    this.classList = new ClassList(this);
    this.attrs = {};
    this._handlers = {};
    this.textContent = "";
    this.innerHTML = "";
    this.value = "";
    this.checked = false;
    this.type = null;
    this.title = "";
    this.open = false;
    this.spellcheck = true;
    this.files = [];
    this.scrollTop = 0;
    this.scrollHeight = 0;
    this.clientHeight = 0;
    this.offsetTop = 0;
    this.style = {};
    this.parent = null;
    this.selectionStart = 0;
    this.selectionEnd = 0;
  }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  hasAttribute(k) { return k in this.attrs; }
  appendChild(c) { this.children.push(c); c.parent = this; return c; }
  addEventListener(t, fn) { (this._handlers[t] = this._handlers[t] || []).push(fn); }
  dispatch(t, ev) { (this._handlers[t] || []).forEach((fn) => fn(ev || { preventDefault() {}, stopPropagation() {} })); }
  querySelectorAll(sel) {
    const out = [];
    let attrName = null, attrVal = null;
    if (/^\[[^\]]+\]$/.test(sel) && sel.startsWith("[")) {
      const inner = sel.slice(1, -1);
      const eq = inner.indexOf("=");
      if (eq >= 0) {
        attrName = inner.slice(0, eq).trim();
        let v = inner.slice(eq + 1).trim();
        if (v.length >= 2 && ((v[0] === '"' && v[v.length - 1] === '"') || (v[0] === "'" && v[v.length - 1] === "'"))) v = v.slice(1, -1);
        attrVal = v;
      } else attrName = inner;
    }
    const walk = (n) => {
      n.children.forEach((c) => {
        const cls = (c._cls || "").split(/\s+/).filter(Boolean);
        if (attrName !== null) {
          if (typeof attrVal === "string") {
            if (c.getAttribute && c.getAttribute(attrName) === attrVal) out.push(c);
          } else if (c.hasAttribute && c.hasAttribute(attrName)) out.push(c);
        } else if (sel.indexOf("details.group") === 0 && cls.includes("group")) {
          if (sel.includes(":not(.idx)") && cls.includes("idx")) { } else out.push(c);
        }
        walk(c);
      });
    };
    walk(this);
    return out;
  }
}
Object.defineProperty(El.prototype, "parentElement", { get() { return this.parent || null; } });
Object.defineProperty(El.prototype, "offsetParent", {
  get() { let n = this.parent; const seen = new Set(); while (n && !seen.has(n)) { seen.add(n); if (String(n.tagName).toUpperCase() === "DETAILS" && !n.open) return null; n = n.parent; } return {}; }
});
Object.defineProperty(El.prototype, "className", {
  get() { return this._cls; },
  set(v) { this._cls = String(v == null ? "" : v).split(/\s+/).filter(Boolean).join(" "); }
});
Object.defineProperty(El.prototype, "setAttribute", { value(k, v) { this.attrs[k] = String(v); } });
Object.defineProperty(El.prototype, "innerHTML", {
  get() { return this.children.map((c) => "<" + c.tagName.toLowerCase() + ">").join(""); },
  set(v) { if (v === "") { this.children.length = 0; } else { this._inner = v; } }
});
const dfltEl = new El("div", "defaultToml");
dfltEl.textContent = mDef[1].replace(/^\n/, "");
const doc = {
  _elements: { defaultToml: dfltEl, source: new El("div", "source"), filter: new El("div", "filter") },
  getElementById(id) { if (!this._elements[id]) this._elements[id] = new El("div", id); return this._elements[id]; },
  createElement(tag) { return new El(tag); },
  body: new El("body")
};
const ctx = vm.createContext({ document: doc, window: {}, URL: { createObjectURL() { return "blob:x"; }, revokeObjectURL() {} }, FileReader: function () {}, Blob, console, setTimeout, clearTimeout, showSaveFilePicker: undefined });
vm.runInContext(mainScript, ctx, { filename: "app.js" });
console.log("--- debug ---");
console.log("title line:", vm.runInContext("lineForCp('languages.zh-hans.title')", ctx));
console.log("kvMap has title:", vm.runInContext("loc.kvMap.has('languages.zh-hans.title')", ctx));
console.log("kv keys containing zh-hans:", vm.runInContext("Array.from(loc.kvMap.keys()).filter(function(k){return k.indexOf('zh-hans')>=0}).join(' | ')", ctx));
console.log("secLines:", vm.runInContext("Array.from((loc.secLines||new Map()).entries()).map(function(e){return e[0]+'='+e[1]}).join(' | ')", ctx));
const tree = doc.getElementById("tree");
console.log("total [data-line] elements:", tree.querySelectorAll("[data-line]").length);
for (let i = 15; i <= 21; i++) {
  const hits = tree.querySelectorAll("[data-line='" + i + "']");
  console.log("data-line=" + i + ":", hits.length ? hits.map(h => (h.getAttribute("data-cp") || "?") + "<" + h.tagName + ">").join(", ") : "(none)");
}
vm.runInContext("jumpTreeToLine(19);", ctx);
console.log("jumpTreeToLine(19) after:", (function () {
  const h = tree.querySelectorAll("[data-line='19']");
  return h.length ? h[0].getAttribute("data-cp") + "/" + h[0]._cls : "(none)";
})());