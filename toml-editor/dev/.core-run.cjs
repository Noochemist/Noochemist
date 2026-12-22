"use strict";
// 极简 DOM 模拟：加载交付物主脚本，执行 init() 与关键交互，验证运行时无致命错误
const fs = require("fs");
const vm = require("vm");
const path = require("path");

const FILE = path.join(__dirname, "..", "hugo.toml.html");
const html = fs.readFileSync(FILE, "utf8");

const mDef = html.match(/<script id="defaultToml" type="text\/plain">([\s\S]*?)<\/script>/);
const scripts = html.match(/<script>([\s\S]*?)<\/script>/g) || [];
const mainScript = scripts[scripts.length - 1].replace(/^<script>/, "").replace(/<\/script>$/, "");

// ---------- 极简 DOM ----------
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
  _syncCls() { this._cls = (this.className || "").split(/\s+/).filter(Boolean).join(" "); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  hasAttribute(k) { return k in this.attrs; }
  appendChild(c) { this.children.push(c); c.parent = this; return c; }
  addEventListener(t, fn) { (this._handlers[t] = this._handlers[t] || []).push(fn); }
  dispatch(t, ev) { (this._handlers[t] || []).forEach((fn) => fn(ev || { preventDefault() {}, stopPropagation() {} })); }
  querySelectorAll(sel) {
    const out = [];
    let attrName = null;
    let attrVal = null;
    if (/^\[[^\]]+\]$/.test(sel) && sel.startsWith("[")) {
      const inner = sel.slice(1, -1);
      const eq = inner.indexOf("=");
      if (eq >= 0) {
        attrName = inner.slice(0, eq).trim();
        let v = inner.slice(eq + 1).trim();
        if (v.length >= 2 && ((v[0] === '"' && v[v.length - 1] === '"') || (v[0] === "'" && v[v.length - 1] === "'"))) {
          v = v.slice(1, -1);
        }
        attrVal = v;
      } else {
        attrName = inner;
      }
    }
    const walk = (n) => {
      n.children.forEach((c) => {
        const cls = (c._cls || "").split(/\s+/).filter(Boolean);
        if (attrName !== null) {
          if (typeof attrVal === "string") {
            if (c.getAttribute && c.getAttribute(attrName) === attrVal) out.push(c);
          } else if (c.hasAttribute && c.hasAttribute(attrName)) out.push(c);
        } else if (sel.indexOf("details.group") === 0 && cls.includes("group")) {
          if (sel.includes(":not(.idx)") && cls.includes("idx")) { /* skip */ }
          else out.push(c);
        }
        walk(c);
      });
    };
    walk(this);
    return out;
  }
  click() {}
  remove() {}
}
Object.defineProperty(El.prototype, "parentElement", {
  get() { return this.parent || null; }
});
Object.defineProperty(El.prototype, "offsetParent", {
  // 与浏览器一致：位于已折叠 <details> 内（含嵌套）的元素 offsetParent 为空，
  // 因此 collectMarks 会把它们当作不可见而跳过
  get() {
    let n = this.parent;
    const seen = new Set();
    while (n && !seen.has(n)) {
      seen.add(n);
      if (String(n.tagName).toUpperCase() === "DETAILS" && !n.open) return null;
      n = n.parent;
    }
    return {};
  }
});
Object.defineProperty(El.prototype, "className", {
  get() { return this._cls; },
  set(v) {
    this._cls = String(v == null ? "" : v).split(/\s+/).filter(Boolean).join(" ");
  }
});
Object.defineProperty(El.prototype, "setAttribute", {
  value(k, v) { this.attrs[k] = String(v); }
});
Object.defineProperty(El.prototype, "innerHTML", {
  get() {
    return this.children.map((c) => "<" + c.tagName.toLowerCase() + ">").join("");
  },
  set(v) {
    if (v === "") { this.children.length = 0; } else { this._inner = v; }
  }
});

// defaultToml 脚本内容即 TOML 源码，模拟其 textContent
const dfltEl = new El("div", "defaultToml");
dfltEl.textContent = mDef[1].replace(/^\n/, "");

const urlobj = { createObjectURL() { return "blob:mock"; }, revokeObjectURL() {} };
const doc = {
  _elements: { defaultToml: dfltEl, source: new El("div", "source"), filter: new El("div", "filter") },
  getElementById(id) {
    if (!this._elements[id]) this._elements[id] = new El("div", id);
    return this._elements[id];
  },
  createElement(tag) { return new El(tag); },
  body: new El("body")
};
const URL = urlobj;
const window = {};
const FileReader = function () {};
FileReader.prototype.readAsText = function () {};
const ctx = vm.createContext({
  document: doc,
  window,
  URL,
  FileReader,
  Blob,
  console,
  setTimeout, clearTimeout,
  showSaveFilePicker: undefined
});

let fail = 0;
try {
  vm.runInContext(mainScript, ctx, { filename: "app.js" });
  console.log("init() 执行无异常");
} catch (e) {
  ++fail;
  console.error("主脚本运行时错误:", e.message);
  console.error(e.stack && e.stack.split("\n").slice(0, 6).join("\n"));
}

if (!fail) {
  // 检查渲染结果
  const tree = doc.getElementById("tree");
  const groups = tree.querySelectorAll("details.group");
  console.log("渲染出的可折叠分组数:", groups.length);
  if (groups.length < 5) { ++fail; console.error("分组数过少"); }

  // 检查状态栏
  const stat = doc.getElementById("statLine").textContent || "";
  if (!stat.includes("配置项")) { ++fail; console.error("状态栏未生成"); } else console.log("状态栏:", stat);

  // 检查文件名显示（回退后仅显示文件名；mock 中 docName 无初始文本，走 docShort 兜底）
  const shortName = vm.runInContext("docShort()", ctx);
  console.log("文件名显示:", shortName);

  // 触发一次源码输入同步（调用全局 onSourceInput 防抖内逻辑）
  const source = doc.getElementById("source");
  const before = source.value;
  try {
    // 模拟用户修改一个源值：baseURL
    const next = before.replace('baseURL = "https://example.org/"', 'baseURL = "https://example.com/"');
    source.value = next;
    vm.runInContext("onSourceInput();", ctx);
    // 防抖异步等待
    setTimeout(() => {
      const after = doc.getElementById("source").value;
      const lc = vm.runInContext("loc.kvMap.get('baseURL').raw", ctx);
      console.log("源码编辑同步:", lc, after.includes('baseURL = "https://example.com/"') ? "OK" : "未同步");
      // 此时左侧树已重渲染
      const g2 = doc.getElementById("tree").querySelectorAll("details.group").length;
      console.log("同步后分组数:", g2);

      // 模拟表单编辑：修改 port
      vm.runInContext("applyEdit('server.port', 8080, '测试修改');", ctx);
      const raw2 = vm.runInContext("loc.kvMap.get('server.port').raw", ctx);
      const src2 = doc.getElementById("source").value;
      console.log("表单编辑同步:", raw2 === "8080" && src2.includes("port = 8080") ? "OK" : "失败 raw=" + raw2);

      // 折叠 / 展开
      vm.runInContext("closedSet.add('languages'); renderTree();", ctx);
      const closed = tree.querySelectorAll("details.group").length;
      console.log("折叠后存在的分组总数(含隐藏):", closed);

      // 数组操作
      vm.runInContext("addArrayItem('menu.main', ['menu','main']);", ctx);
      const arrRaw = vm.runInContext("loc.kvMap.size", ctx);
      console.log("新增数组项后 kvMap.size:", arrRaw);
      vm.runInContext("delArrayItem('menu.main[0]');", ctx);
      console.log("删除数组项后 kvMap.size:", vm.runInContext("loc.kvMap.size", ctx));

      // 过滤
      const filter = doc.getElementById("filter");
      filter.value = "port";
      vm.runInContext("renderTree();", ctx);
      const gF = tree.querySelectorAll("details.group").length;
      console.log("过滤 'port' 后分组数:", gF);

      // 点击互跳导航（替代旧的滚动同步）
      vm.runInContext("collectMarks();", ctx);
      const marks = vm.runInContext("marks.length", ctx);
      console.log("跳转标记数:", marks);
      if (marks === 0) { ++fail; console.error("无 data-line 标记"); }
      vm.runInContext("jumpSrcTo('server.port');", ctx);
      console.log("左控件点击→源码滚动:", vm.runInContext("srcEl.scrollTop", ctx));
      const srcLine = vm.runInContext("lineForCp('server.port')", ctx);
      console.log("server.port 位于第", srcLine, "行");
      vm.runInContext("jumpTreeToLine(" + srcLine + ");", ctx);
      console.log("源码点击→树滚动:", vm.runInContext("treeEl.scrollTop", ctx));
      vm.runInContext(`
        var srcInp = srcEl;
        srcInp.value = SOURCE;
        srcInp.selectionStart = 0;
        onSrcCursor();
      `, ctx);
      console.log("光标跳转执行无异常");

      // 需求 3：全部折叠后，点击源码应自动展开对应分组并定位到参数（先恢复完整视图）
      vm.runInContext(`
        filterEl.value = "";
        treeEl.querySelectorAll("details.group").forEach(function (d) {
          if (!d.classList.contains("idx")) closedSet.add(d.getAttribute("data-cp"));
          d.open = false;
        });
        renderTree();
      `, ctx);
      const closedAll = tree.querySelectorAll("details.group:not(.idx)").length;
      console.log("全部折叠后的分组数:", closedAll);
      const lineServer = vm.runInContext("lineForCp('server.port')", ctx);
      vm.runInContext("jumpTreeToLine(" + lineServer + ");", ctx);
      const openedAfter = vm.runInContext(`
        (function () {
          var d = null;
          treeEl.querySelectorAll("[data-cp]").forEach(function (n) {
            if (n.getAttribute("data-cp") === "server") d = n;
          });
          return d ? d.open : false;
        })()
      `, ctx);
      console.log("折叠后点击源码→自动展开 server 分组:", openedAfter ? "OK" : "未展开");
      if (!openedAfter) { ++fail; console.error("折叠后点击源码未展开对应分组"); }

      // 需求 3（树侧）：点击源码后，参数对应行闪现高亮
      const rowFlashInfo = vm.runInContext(`
        (function () {
          var l = treeEl.querySelectorAll("[data-line='" + ${lineServer} + "']");
          return { count: l.length };
        })()
      `, ctx);
      const rowFlash = rowFlashInfo.count
              ? (vm.runInContext(`(function () { var l = treeEl.querySelectorAll("[data-line='" + ${lineServer} + "']"); return l.length ? (l[0]._cls || "") : ""; })()`, ctx).indexOf("flashrow") !== -1)
              : false;
      console.log("点击源码→参数行高亮:", rowFlash ? "OK" : "未触发");
      if (!rowFlash) { ++fail; console.error("点击源码后参数行未闪现高亮"); }

      // 需求 3：点击可视参数后，源码对应行闪现高亮
      const hlEl = doc.getElementById("srcHl");
      vm.runInContext("jumpSrcTo('server.port');", ctx);
      const hlOn = hlEl.classList.contains("on");
      const hlTop = hlEl.style && hlEl.style.top;
      console.log("点击参数→源码行高亮:", hlOn ? "OK(已触发)" : "未触发", "top=" + hlTop);
      if (!hlOn) { ++fail; console.error("点击参数后源码行未闪现高亮"); }
      if (!(hlTop && String(hlTop).length)) { ++fail; console.error("源码高亮层未定位到行"); }

      // 需求 2（非全折叠）：单独折叠 server 组后点击其行，也应展开并定位
      vm.runInContext("closedSet.add('server'); renderTree();", ctx);
      const lineHost = vm.runInContext("lineForCp('server.port')", ctx);
      vm.runInContext("jumpTreeToLine(" + lineHost + ");", ctx);
      const hostOpened = vm.runInContext(`
        (function () {
          var d = null;
          treeEl.querySelectorAll("[data-cp]").forEach(function (n) {
            if (n.getAttribute("data-cp") === "server") d = n;
          });
          return d ? d.open : false;
        })()
      `, ctx);
      console.log("折叠 server 后点 host 行→自动展开:", hostOpened ? "OK" : "未展开");
      if (!hostOpened) { ++fail; console.error("单独折叠某组后点击其行未展开"); }

      // 键入即更新（input 事件实时生效，不重新渲染树）
      vm.runInContext(`
        var inp = makeControl('baseURL', 'baseURL', 'string', 'https://example.org/');
        inp.value = 'https://live.example.com/';
        inp.dispatch('input');
      `, ctx);
      const liveRaw = vm.runInContext(`loc.kvMap.get('baseURL').raw`, ctx);
      const liveSrc = doc.getElementById("source").value;
      console.log("字符串键入即更新:", liveRaw === '"https://live.example.com/"' && liveSrc.includes('baseURL = "https://live.example.com/"') ? "OK" : "失败 raw=" + liveRaw);
      vm.runInContext(`
        var inp2 = makeControl('server.port', 'server.port', 'number', 1313);
        inp2.value = '8888';
        inp2.dispatch('input');
      `, ctx);
      const liveRaw2 = vm.runInContext(`loc.kvMap.get('server.port').raw`, ctx);
      console.log("数字键入即更新:", liveRaw2 === "8888" ? "OK" : "失败 raw=" + liveRaw2);

      // 载回示例
      vm.runInContext("loadFromText(DEFAULT_SRC, '内置示例.toml');", ctx);
      const gBack = tree.querySelectorAll("details.group").length;
      const backSrc = doc.getElementById("source").value;
      console.log("载回示例后分组数:", gBack, "注释保留:", backSrc.includes("# 多语言") ? "OK" : "丢失");

      // ---- 回归 1：点击分组头行（[languages]/[languages.zh-hans]）应命中对应分组，而非上一个参数
      const lineDef = vm.runInContext("lineForCp('defaultContentLanguage')", ctx);
      const lineLang = vm.runInContext("lineForCp('languages')", ctx);
      const lineZh = vm.runInContext("lineForCp('languages.zh-hans')", ctx);
      console.log("分组头行号(0基):", lineDef, lineLang, lineZh);
      if (!(lineLang > lineDef && lineZh > lineLang)) {
        ++fail; console.error("分组头行号未落在 defaultContentLanguage 之后(此前返回0导致跳错)");
      }
      vm.runInContext("jumpTreeToLine(" + lineLang + ");", ctx);
      const langHit = vm.runInContext(`
        (function () {
          var l = treeEl.querySelectorAll("[data-line='" + ${lineLang} + "']");
          return l.length ? (l[0].getAttribute("data-cp") || "") + "/" + (l[0]._cls || "") : "";
        })()
      `, ctx);
      console.log("点击 [languages] 行→命中:", langHit);
      if (!String(langHit).includes("languages") || !String(langHit).includes("flashrow")) {
        ++fail; console.error("点击外层分组头行未跳转到对应分组");
      }
      vm.runInContext("jumpTreeToLine(" + lineZh + ");", ctx);
      const zhHit = vm.runInContext(`
        (function () {
          var l = treeEl.querySelectorAll("[data-line='" + ${lineZh} + "']");
          return l.length ? (l[0].getAttribute("data-cp") || "") : "";
        })()
      `, ctx);
      console.log("点击 [languages.zh-hans] 行→命中:", zhHit);
      if (String(zhHit) !== "languages.zh-hans") {
        ++fail; console.error("点击内层分组头行未命中 languages.zh-hans");
      }
      // 内层 kv 行仍命中自身（确认修复未破坏叶子参数路径；字段行无 data-cp，命中类名即证明精确落在对应行）
      const titleLine = vm.runInContext("lineForCp('languages.zh-hans.title')", ctx);
      vm.runInContext("jumpTreeToLine(" + titleLine + ");", ctx);
      const kvHit = vm.runInContext(`
        (function () {
          var l = treeEl.querySelectorAll("[data-line='" + ${titleLine} + "']");
          if (!l.length) return "none";
          return l[0].tagName + "/" + (l[0]._cls || "");
        })()
      `, ctx);
      console.log("点击 title 行→命中:", kvHit);
      if (!/DIV\/.*field/.test(String(kvHit))) {
        ++fail; console.error("点击叶子参数行未命中自身");
      }

      // ---- 回归 2：行号换算（0基行号→可视行）差一修复；清空行栏后走公式分支，以"高亮绝对位置=12+行号*行高"校验
      vm.runInContext("glnList.length = 0;", ctx);
      const lnPort = vm.runInContext("lineForCp('server.port')", ctx);
      vm.runInContext("jumpSrcTo('server.port');", ctx);
      const absTop = parseFloat(hlEl.style.top) + (doc.getElementById("source").scrollTop || 0);
      const expTop = 12 + lnPort * 20.8;
      console.log("源码高亮绝对定位 top:", absTop, "期望(12+行号*20.8):", expTop);
      if (Math.abs(absTop - expTop) > 0.001) {
        ++fail; console.error("源码高亮行存在差一偏移");
      }

      const st = doc.getElementById("status").textContent;
      console.log("最终状态:", st);
      console.log(fail ? "存在失败" : "运行时全流程验证通过");
    }, 500);
  } catch (e) {
    ++fail;
    console.error("交互模拟错误:", e.message);
  }
}
setTimeout(() => process.exit(fail ? 1 : 0), 1800);