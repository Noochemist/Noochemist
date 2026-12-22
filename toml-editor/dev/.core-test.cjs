// 核心算法验证：locator（源码原位定位）+ valueLiteral（库复用格式化） 与 smol-toml 树对齐
const fs = require('fs');
const path = require('path');
const libSrc = fs.readFileSync('/tmp/jtoml-check/node_modules/smol-toml/dist/index.cjs', 'utf8');
const src = fs.readFileSync(path.join(__dirname, 'hugo.toml'), 'utf8');

const mod = { exports: {} };
new Function('exports', 'module', libSrc)(mod.exports, mod);
const T = mod.exports;

// ---------- 复用 smol-toml 的格式化函数（取自其 stringify 模块原码） ----------
const BARE = /^[a-z0-9-_]+$/i;
const HAS_WF = !!String.prototype.isWellFormed;
function fmtStrQ(s) {
  return (HAS_WF ? JSON.stringify(s.toWellFormed()) : JSON.stringify(s)).replaceAll('\u007f', '\\u007f');
}
function fmtKeyQ(s) {
  if (BARE.test(s)) return s;
  return fmtStrQ(s);
}
function tpOf(o) {
  let t = typeof o;
  if (t === 'object') {
    if (Array.isArray(o)) return 'array';
    if (typeof o.getUTCDate === 'function' && o instanceof Date) return 'date';
  }
  return t;
}
function vTbl(o, d) {
  const ks = Object.keys(o);
  if (!ks.length) return '{}';
  let r = '{ ';
  for (let i = 0; i < ks.length; i++) {
    if (i) r += ', ';
    r += fmtKeyQ(ks[i]) + ' = ' + vLit(o[ks[i]], tpOf(o[ks[i]]), d - 1);
  }
  return r + ' }';
}
function vArr(a, d) {
  if (!a.length) return '[]';
  let r = '[ ';
  for (let i = 0; i < a.length; i++) {
    if (i) r += ', ';
    r += vLit(a[i], tpOf(a[i]), d - 1);
  }
  return r + ' ]';
}
function vLit(v, t, d) {
  if (d === 0) throw new Error('max depth');
  switch (t) {
    case 'number':
      if (isNaN(v)) return 'nan';
      if (v === Infinity) return 'inf';
      if (v === -Infinity) return '-inf';
      if (Number.isInteger(v) && !Number.isSafeInteger(v)) return v.toFixed(1);
    // fallthrough
    case 'bigint':
    case 'boolean':
      return v.toString();
    case 'string':
      return fmtStrQ(v);
    case 'date':
      return v.toISOString();
    case 'object':
      return vTbl(v, d);
    case 'array':
      return vArr(v, d);
  }
  return '';
}
function valueLiteral(v) { return vLit(v, tpOf(v), 900); }
const lit = v => JSON.stringify(valueLiteral(v));

function parseDoc(s) { return T.parse(s, { integersAsBigInt: 'asNeeded', useLegacyDate: true }); }

// ---------- Locator（轻量文本定位器：只切文本区间，不做 TOML 语义判断） ----------
function canon(segs) {
  let s = '';
  for (const seg of segs) {
    if (typeof seg === 'number') { s += '[' + seg + ']'; continue; }
    s += (s ? '.' : '') + fmtKeyQ(seg);
  }
  return s;
}
function skipWS(s, p) { while (p < s.length && (s[p] === ' ' || s[p] === '\t' || s[p] === '\r')) p++; return p; }
function skipStr(s, p) {
  const q = s[p], N = s.length;
  const tri = s[p + 1] === q && s[p + 2] === q;
  let i = p + (tri ? 3 : 1);
  while (i < N) {
    if (q === '"' && s[i] === '\\') { i += 2; continue; }
    if (s[i] === q) {
      if (!tri || (s[i + 1] === q && s[i + 2] === q)) return i + (tri ? 3 : 1);
      i++; continue;
    }
    i++;
  }
  return N;
}
function endOfLine(s, p) {
  let i = p;
  while (i < s.length && s[i] !== '\n') i++;
  if (s[i] === '\n') i++;
  return i;
}
function readKeys(s, p) {
  const segs = [];
  for (;;) {
    p = skipWS(s, p);
    if (s[p] === '"' || s[p] === "'") {
      const e = skipStr(s, p);
      segs.push(s.slice(p + 1, e - 1));
      p = e;
    } else {
      let st = p;
      while (p < s.length && /[A-Za-z0-9_-]/.test(s[p])) p++;
      segs.push(s.slice(st, p));
      p = skipWS(s, p);
    }
    if (s[p] === '.') { p++; continue; }
    break;
  }
  return { segs, next: p };
}
function parseHeaderSegs(s, a, b) {
  const segs = []; let p = a;
  while (p < b) {
    p = skipWS(s, p);
    if (s[p] === '"' || s[p] === "'") {
      const e = skipStr(s, p);
      segs.push(s.slice(p + 1, Math.min(e - 1, b)));
      p = e;
    } else if (/[A-Za-z0-9_-]/.test(s[p])) {
      let st = p;
      while (p < b && /[A-Za-z0-9_-]/.test(s[p])) p++;
      segs.push(s.slice(st, p));
    } else p++;
    p = skipWS(s, p);
    if (s[p] === '.') p++;
  }
  return segs;
}
function skipValueEnd(s, p) {
  const N = s.length;
  const c = s[p];
  if (c === '"' || c === "'") return skipStr(s, p);
  if (c === '[' || c === '{') {
    let depth = 0, i = p;
    while (i < N) {
      const cc = s[i];
      if (cc === '"' || cc === "'") { i = skipStr(s, i); continue; }
      if (cc === '[' || cc === '{') depth++;
      else if (cc === ']' || cc === '}') { depth--; if (depth === 0) return i + 1; }
      i++;
    }
    return N;
  }
  let i = p;
  while (i < N && !/[\s#"=]/.test(s[i])) i++;
  return i;
}
function resolveSectionPath(doc, segs) {
  const path = []; let node = doc;
  for (const n of segs) {
    if (Array.isArray(node) && node.length) {
      path.push(node.length - 1);
      node = node[node.length - 1];
    }
    if (node && typeof node === 'object' && !(node instanceof Date) && !Array.isArray(node)) {
      path.push(n);
      node = node[n];
    } else {
      path.push(n);
      node = undefined;
    }
  }
  return path;
}
function scan(doc, src) {
  const kvMap = new Map();
  const sections = new Map();
  const order = [];
  const N = src.length;
  let ctx = [];
  let ctxArr = null;
  const arrCount = {};
  let i = 0;
  while (i < N) {
    while (i < N && (src[i] === ' ' || src[i] === '\t' || src[i] === '\r' || src[i] === '\n')) i++;
    if (i >= N) break;
    if (src[i] === '#') { while (i < N && src[i] !== '\n') i++; continue; }
    const stmtStart = i;
    if (src[i] === '[') {
      const isArr = src[i + 1] === '[';
      let j = i + (isArr ? 2 : 1), k = j, depth = 0;
      while (k < N) {
        const c = src[k];
        if (c === '"' || c === "'") { k = skipStr(src, k); continue; }
        if (c === '[') depth++;
        else if (c === ']') { if (depth === 0) break; depth--; }
        k++;
      }
      const close = k;
      const headerEnd = isArr ? close + 2 : close + 1;
      const segs = parseHeaderSegs(src, j, close);
      if (isArr) {
        const key = canon(segs);
        const idx = arrCount[key] ?? 0;
        arrCount[key] = idx + 1;
        ctx = segs.slice();
        ctxArr = { key, idx };
        if (!sections.has(key)) sections.set(key, { segs, blocks: [] });
        sections.get(key).blocks.push({ headerStart: stmtStart, headerEnd, kvEnd: endOfLine(src, headerEnd) });
        order.push({ start: stmtStart, type: 'array', canon: key });
      } else {
        const segs2 = resolveSectionPath(doc, segs);
        order.push({ start: stmtStart, type: 'section', canon: canon(segs2) });
        ctx = segs2.slice();
        ctxArr = null;
      }
      i = endOfLine(src, headerEnd);
      continue;
    }
    const rk = readKeys(src, i);
    let p = skipWS(src, rk.next);
    if (src[p] !== '=') { i = endOfLine(src, i); continue; }
    p = skipWS(src, p + 1);
    const valueStart = p;
    const valueEnd = skipValueEnd(src, p);
    const path = (ctxArr ? ctx.concat([ctxArr.idx]) : ctx).concat(rk.segs);
    const cpath = canon(path);
    const lineEnd = endOfLine(src, valueEnd);
    if (ctxArr) {
      const blk = sections.get(ctxArr.key);
      if (blk && blk.blocks.length) blk.blocks[blk.blocks.length - 1].kvEnd = lineEnd;
    }
    kvMap.set(cpath, { valueStart, valueEnd, raw: src.slice(valueStart, valueEnd) });
    order.push({ start: stmtStart, type: 'kv', canon: cpath });
    i = lineEnd;
  }
  return { kvMap, sections, order };
}

// ---------- 树对齐验证：遍历 DOC 收集所有叶子/数组 canon，检查 kvMap 覆盖 ----------
function walk(doc, segs, out) {
  for (const key of Object.keys(doc)) {
    const val = doc[key];
    const p = segs.concat([key]);
    const t = tpOf(val);
    out.push({ path: p, canon: canon(p), val, type: t });
    if (t === 'object') walk(val, p, out);
    else if (t === 'array') {
      for (let i = 0; i < val.length; i++) {
        out.push({ path: p.concat([i]), canon: canon(p.concat([i])), val: val[i], type: tpOf(val[i]) });
        if (tpOf(val[i]) === 'object') walk(val[i], p.concat([i]), out);
      }
    }
  }
}

const doc = parseDoc(src);
const loc = scan(doc, src);
const treeKeys = [];
walk(doc, [], treeKeys);

// 检查：每个叶子标量/数组（非内嵌表结构）都能在 kvMap 中定位
const checks = [];
let miss = 0;
for (const tk of treeKeys) {
  if (tk.type === 'object') continue; // 表组不定位
  const e = loc.kvMap.get(tk.canon);
  if (!e) { misses(tk); miss++; }
  else checks.push({ tk, e });
}
function misses() { if (!misses.arr) misses.arr = []; }
// collect misses properly
const misses_out = [];
for (const tk of treeKeys) {
  if (tk.type === 'object') continue;
  if (!loc.kvMap.has(tk.canon)) misses_out.push(tk.canon);
}
misses_out.sort();
// 反查：kvMap 中的路径都能回树
const kvKeys = [...loc.kvMap.keys()].sort();
const kvNotInTree = kvKeys.filter(k => !treeKeys.some(t => t.canon === k));

// ---------- 原位替换演练：对若干字段改值，验证：注释保留 + 重解析一致 + 仅值变化 ----------
function applyValue(cpath, val) {
  const e = loc.kvMap.get(cpath);
  const litS = valueLiteral(val);
  const cur = src.slice(e.valueStart, e.valueEnd);
  if (cur === litS) return src;
  return src.slice(0, e.valueStart) + litS + src.slice(e.valueEnd);
}

// theme 实际归属 + 顶层键盘点
function findPath(o, segs, target, found) {
  for (const k of Object.keys(o)) {
    const v = o[k];
    const p = segs.concat([k]);
    if (k === target) found.push(canon(p));
    if (v && typeof v === 'object' && !(v instanceof Date) && !Array.isArray(v)) findPath(v, p, target, found);
  }
}
const themePaths = [];
findPath(doc, [], 'theme', themePaths);
const avatarPaths = [];
findPath(doc, [], 'avatar', avatarPaths);

// 挑几类字段演练（全部采用解析树中的真实路径）
const samples = [
  ['baseURL', 'https://example.org/new-blog/'],
  ['defaultContentLanguage', 'zh-cn'],
  ['build.writeStats', true],
  ['outputs.home', ['HTML', 'RSS', 'JSON']],
  ['languages.zh-hans.title', 'My HugMedia Blog 中文'],
  ['params.author.avatar', 'https://img.example/a.png'],
  ['pagination.pagerSize', 22],
  ['imaging.avif.quality', 86],
  ['markup.goldmark.renderer.unsafe', false],
];
const themeLine = 'theme real path(s): ' + (themePaths.length ? themePaths.join(' | ') : '(none in tree)');
const avatarLine = 'avatar real path(s): ' + (avatarPaths.length ? avatarPaths.join(' | ') : '(none in tree)');
const edits = [];
let okAll = true;
for (const [cp, nv] of samples) {
  const e = loc.kvMap.get(cp);
  if (!e) { edits.push(cp + ': NOT FOUND'); okAll = false; continue; }
  const ns = applyValue(cp, nv);
  try {
    const nd = parseDoc(ns);
    const arr = cp.split('.').reduce((a, k) => (a == null ? a : a[k]), nd);
    edits.push(cp + ': value-ok=' + (JSON.stringify(arr) === JSON.stringify(nv)) + ' lit=' + lit(valueLiteral(nv)));
    if (JSON.stringify(arr) !== JSON.stringify(nv)) okAll = false;
  } catch (err) {
    edits.push(cp + ': REPARSE FAIL ' + err.message.split('\n')[0]);
    okAll = false;
  }
}

// 数组表增删演练
function groupBoundary(key) {
  const blks = loc.sections.get(key).blocks;
  const last = blks[blks.length - 1];
  for (const st of loc.order) if (st.start >= last.kvEnd) return st.start;
  return src.length;
}
function removeBlock(key, idx) {
  const blk = loc.sections.get(key).blocks[idx];
  let ns = src.slice(0, blk.headerStart) + src.slice(blk.kvEnd);
  ns = ns.replace(/\n{3,}/g, '\n\n');
  return ns;
}
const menuKey = 'menu.main';
const menuTest = [];
{
  const before = doc.menu.main.length;
  const ns = removeBlock(menuKey, before - 1);
  const nd = parseDoc(ns);
  menuTest.push('remove-last: before=' + before + ' after=' + nd.menu.main.length + ' ok=' + (nd.menu.main.length === before - 1));
  if (nd.menu.main.length !== before - 1) okAll = false;
  // 加回：在 boundary 前插入
  const blk = loc.sections.get(menuKey).blocks[0];
  const ind = '  ';
  const proto = nd.menu.main[0] || {};
  let block2 = '[[menu.main]]\n';
  for (const k of Object.keys(proto)) {
    const v0 = proto[k];
    let def;
    if (typeof v0 === 'string') def = '';
    else if (typeof v0 === 'boolean') def = true;
    else if (typeof v0 === 'number') def = 0;
    else if (v0 instanceof Date) def = new Date();
    else def = '';
    block2 += ind + k + ' = ' + valueLiteral(def) + '\n';
  }
  const bp = groupBoundary(menuKey);
  const ns2 = ns.slice(0, bp) + block2 + '\n' + ns.slice(bp);
  const nd2 = parseDoc(ns2);
  menuTest.push('re-add: count=' + nd2.menu.main.length + ' ok=' + (nd2.menu.main.length === before));
  if (nd2.menu.main.length !== before) okAll = false;
  menuTest.push('re-add-first-key=' + Object.keys(nd2.menu.main[0]).join(','));
}

const lines = [];
lines.push(themeLine);
lines.push(avatarLine);
lines.push('TREE leaf count (excl object): ' + treeKeys.filter(t => t.type !== 'object').length);
lines.push('kvMap size: ' + kvMapSize());
function kvMapSize() { return loc.kvMap.size; }
lines.push('MISSES from tree: ' + (misses_out.length ? misses_out.join(' | ') : 'none'));
lines.push('kv not in tree: ' + (kvNotInTree.length ? kvNotInTree.join(' | ') : 'none'));
lines.push('EDIT TESTS:');
lines.push(edits.join('\n'));
lines.push('MENU TESTS:');
lines.push(menuTest.join('\n'));
lines.push(okAll ? 'ALL OK' : 'FAILURES PRESENT');
fs.writeFileSync(path.join(__dirname, '.core.out'), lines.join('\n') + '\n', 'utf8');
console.log('done');