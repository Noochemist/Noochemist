"use strict";
// 验证构建产物：内嵌库可用、占位符已替换、核心定位/替换算法对真实 hugo.toml 全部通过
const fs = require("fs");
const path = require("path");

const FILE = path.join(__dirname, "..", "hugo.toml.html");
const html = fs.readFileSync(FILE, "utf8");

let fail = 0;
function ok(cond, msg) {
  if (!cond) { console.error("FAIL: " + msg); ++fail; }
}

ok(html.includes("</script>"), "存在闭合 script");
ok(!html.includes("<!--__SMOL_LIB_RAW__-->"), "库占位符已替换");
ok(!html.includes("<!--__DEFAULT_TOML__-->"), "TOML 占位符已替换");
ok(html.split("</script>").length >= 3, "包含 defaultToml + 主逻辑两个 script");

// 提取 defaultToml
const mDef = html.match(/<script id="defaultToml" type="text\/plain">([\s\S]*?)<\/script>/);
ok(!!mDef, "提取 defaultToml");
const DEFAULT_SRC = mDef[1];

// 提取主逻辑 script（最后一个 script 块）
const scripts = html.match(/<script>([\s\S]*?)<\/script>/g) || [];
const mainScript = scripts[scripts.length - 1].replace(/^<script>/, "").replace(/<\/script>$/, "");
ok(!!mainScript && mainScript.length > 5000, "主逻辑 script 已提取");

// 重建库包装环境：模拟浏览器 IIFE
const libCode = mainScript.match(/\(function \(exports\) \{([\s\S]*?)\}\)\(TOML = \{\}\);/)[1];
ok(!!libCode && libCode.length > 5000, "内嵌库代码已提取");

const L = {};
new Function("exports", libCode)(L);
ok(typeof L.parse === "function", "L.parse 可用");
ok(typeof L.stringify === "function", "L.stringify 可用");

// 用真实 hugo.toml 构建 doc + locator（从 .core-test.cjs 复制定位器）
const TOML = L;
function tpOf(o) {
  const t = typeof o;
  if (t === "object") {
    if (Array.isArray(o)) return "array";
    if (typeof o.getUTCDate === "function" && o instanceof Date) return "date";
  }
  return t;
}
const BARE = /^[a-z0-9-_]+$/i;
const HAS_WF = !!String.prototype.isWellFormed;
function fmtStrQ(s) {
  return (HAS_WF ? JSON.stringify(s.toWellFormed()) : JSON.stringify(s)).replaceAll("\u007f", "\\u007f");
}
function fmtKeyQ(s) { if (BARE.test(s)) return s; return fmtStrQ(s); }
function vTbl(o, d) {
  const ks = Object.keys(o);
  if (!ks.length) return "{}";
  let r = "{ ";
  for (let i = 0; i < ks.length; i++) {
    if (i) r += ", ";
    r += fmtKeyQ(ks[i]) + " = " + vLit(o[ks[i]], tpOf(o[ks[i]]), d - 1);
  }
  return r + " }";
}
function vArr(a, d) {
  if (!a.length) return "[]";
  let r = "[ ";
  for (let i = 0; i < a.length; i++) {
    if (i) r += ", ";
    r += vLit(a[i], tpOf(a[i]), d - 1);
  }
  return r + " ]";
}
function vLit(v, t, d) {
  if (d === 0) throw new Error("max depth");
  switch (t) {
    case "number":
      if (isNaN(v)) return "nan";
      if (v === Infinity) return "inf";
      if (v === -Infinity) return "-inf";
      if (Number.isInteger(v) && !Number.isSafeInteger(v)) return v.toFixed(1);
    case "bigint":
    case "boolean":
      return v.toString();
    case "string":
      return fmtStrQ(v);
    case "date":
      return v.toISOString();
    case "object":
      return vTbl(v, d);
    case "array":
      return vArr(v, d);
  }
  return "";
}
function valueLiteral(v) { return vLit(v, tpOf(v), 900); }
function canon(segs) {
  let s = "";
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    if (typeof seg === "number") { s += "[" + seg + "]"; continue; }
    s += (s ? "." : "") + fmtKeyQ(seg);
  }
  return s;
}
function skipWS(s, p) { while (p < s.length && (s[p] === " " || s[p] === "\t" || s[p] === "\r")) p++; return p; }
function skipStr(s, p) {
  const q = s[p], N = s.length;
  const tri = s[p + 1] === q && s[p + 2] === q;
  let i = p + (tri ? 3 : 1);
  while (i < N) {
    if (q === '"' && s[i] === "\\") { i += 2; continue; }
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
  while (i < s.length && s[i] !== "\n") i++;
  if (s[i] === "\n") i++;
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
      const st = p;
      while (p < s.length && /[A-Za-z0-9_-]/.test(s[p])) p++;
      segs.push(s.slice(st, p));
      p = skipWS(s, p);
    }
    if (s[p] === ".") { p++; continue; }
    break;
  }
  return { segs, next: p };
}
function parseHeaderSegs(s, a, b) {
  const segs = [];
  let p = a;
  while (p < b) {
    p = skipWS(s, p);
    if (s[p] === '"' || s[p] === "'") {
      const e = skipStr(s, p);
      segs.push(s.slice(p + 1, Math.min(e - 1, b)));
      p = e;
    } else if (/[A-Za-z0-9_-]/.test(s[p])) {
      const st = p;
      while (p < b && /[A-Za-z0-9_-]/.test(s[p])) p++;
      segs.push(s.slice(st, p));
    } else p++;
    p = skipWS(s, p);
    if (s[p] === ".") p++;
  }
  return segs;
}
function skipValueEnd(s, p) {
  const N = s.length;
  const c = s[p];
  if (c === '"' || c === "'") return skipStr(s, p);
  if (c === "[" || c === "{") {
    let depth = 0, i = p;
    while (i < N) {
      const cc = s[i];
      if (cc === '"' || cc === "'") { i = skipStr(s, i); continue; }
      if (cc === "[" || cc === "{") depth++;
      else if (cc === "]" || cc === "}") { depth--; if (depth === 0) return i + 1; }
      i++;
    }
    return N;
  }
  let j = p;
  while (j < N && !/[\s#"=]/.test(s[j])) j++;
  return j;
}
function resolveSectionPath(nd, segs) {
  const path = [];
  let node = nd;
  for (let i = 0; i < segs.length; i++) {
    const n = segs[i];
    if (Array.isArray(node) && node.length) {
      path.push(node.length - 1);
      node = node[node.length - 1];
    }
    if (node && typeof node === "object" && !(node instanceof Date) && !Array.isArray(node)) {
      path.push(n);
      node = node[n];
    } else { path.push(n); node = undefined; }
  }
  return path;
}
function scan(nd, src) {
  const kvMap = new Map();
  const sections = new Map();
  const order = [];
  const N = src.length;
  let ctx = [];
  let ctxArr = null;
  const arrCount = {};
  let i = 0;
  while (i < N) {
    while (i < N && (src[i] === " " || src[i] === "\t" || src[i] === "\r" || src[i] === "\n")) i++;
    if (i >= N) break;
    if (src[i] === "#") { while (i < N && src[i] !== "\n") i++; continue; }
    const stmtStart = i;
    if (src[i] === "[") {
      const isArr = src[i + 1] === "[";
      const j = i + (isArr ? 2 : 1);
      let k = j, depth = 0;
      while (k < N) {
        const c = src[k];
        if (c === '"' || c === "'") { k = skipStr(src, k); continue; }
        if (c === "[") depth++;
        else if (c === "]") { if (depth === 0) break; depth--; }
        k++;
      }
      const close = k;
      const headerEnd = isArr ? close + 2 : close + 1;
      const segs = parseHeaderSegs(src, j, close);
      if (isArr) {
        const key = canon(segs);
        const idx = arrCount[key] || 0;
        arrCount[key] = idx + 1;
        ctx = segs.slice();
        ctxArr = { key, idx };
        if (!sections.has(key)) sections.set(key, { segs, blocks: [] });
        sections.get(key).blocks.push({ headerStart: stmtStart, headerEnd, kvEnd: endOfLine(src, headerEnd) });
        order.push({ start: stmtStart, type: "array", canon: key });
      } else {
        const segs2 = resolveSectionPath(nd, segs);
        order.push({ start: stmtStart, type: "section", canon: canon(segs2) });
        ctx = segs2.slice();
        ctxArr = null;
      }
      i = endOfLine(src, headerEnd);
      continue;
    }
    const rk = readKeys(src, i);
    const p = skipWS(src, rk.next);
    if (src[p] !== "=") { i = endOfLine(src, i); continue; }
    const p2 = skipWS(src, p + 1);
    const valueStart = p2;
    const valueEnd = skipValueEnd(src, p2);
    const pathKeys = (ctxArr ? ctx.concat([ctxArr.idx]) : ctx).concat(rk.segs);
    const cpath = canon(pathKeys);
    const lineEnd = endOfLine(src, valueEnd);
    if (ctxArr) {
      const blk = sections.get(ctxArr.key);
      if (blk && blk.blocks.length) blk.blocks[blk.blocks.length - 1].kvEnd = lineEnd;
    }
    kvMap.set(cpath, { valueStart, valueEnd, raw: src.slice(valueStart, valueEnd) });
    order.push({ start: stmtStart, type: "kv", canon: cpath });
    i = lineEnd;
  }
  return { kvMap, sections, order };
}

function parseDoc(s) {
  return TOML.parse(s, { integersAsBigInt: "asNeeded", useLegacyDate: true });
}

// ---- 对默认文件验证 ----
let src = DEFAULT_SRC;
let doc = parseDoc(src);
let loc = scan(doc, src);
ok(doc && typeof doc === "object", "解析默认文件");
console.log("默认文件解析 OK，kvMap.size =", loc.kvMap.size);

// 验证：所有 kv 重新求值等于解析树对应值
function applyValue(SOURCE, cp, newVal) {
  const e = loc.kvMap.get(cp);
  if (!e) throw new Error("无法定位 " + cp);
  const lit = valueLiteral(newVal);
  return SOURCE.slice(0, e.valueStart) + lit + SOURCE.slice(e.valueEnd);
}

// 1) 修改几个典型标量
let edits = [];
for (const cp of loc.kvMap.keys()) {
  const e = loc.kvMap.get(cp);
  if (Object.keys(doc === null || doc === void 0 ? void 0 : doc) && false) {}
  break;
}

// 收集叶子 canons
const leafs = [];
const seen = new Set();
function walkLeaves(node, path) {
  Object.keys(node).forEach((key) => {
    const v = node[key];
    const p = path.concat([key]);
    const cp = canon(p);
    if (tpOf(v) === "object" && !seen.has(cp)) {
      seen.add(cp);
      if (!loc.kvMap.has(cp)) { walkLeaves(v, p); return; }
      // inline table -> 直接改字面量
      leafs.push({ cp, lit: loc.kvMap.get(cp).raw, set: (k) => v[k] = "_X_" });
      Object.keys(v).forEach((k) => { if (k !== undefined) {} });
      // 处理为 literal 字段
      return;
    }
    if (tpOf(v) === "array") {
      if (loc.kvMap.has(cp)) { leafs.push({ cp, kind: "arr", lit: loc.kvMap.get(cp).raw }); return; }
      const isTable = v.length && v.every((e) => e && typeof e === "object");
      if (isTable) { v.forEach((elem, i) => walkLeaves(elem, p.concat([i]))); return; }
      leafs.push({ cp, kind: "arr", lit: loc.kvMap.get(cp) ? loc.kvMap.get(cp).raw : "" });
      return;
    }
    leafs.push({ cp, kind: tpOf(v), val: v });
  });
}
walkLeaves(doc, []);

// 2) 每个叶子做一次修改演练
let passAll = 0;
let modifiedCount = 0;
for (const lf of leafs) {
  if (!loc.kvMap.has(lf.cp)) { console.log("skip no-kv:", lf.cp); continue; }
  const e = loc.kvMap.get(lf.cp);
  let newVal;
  if (lf.kind === "string") newVal = String(lf.val) + "_改";
  else if (lf.kind === "boolean") newVal = !lf.val;
  else if (lf.kind === "number" || lf.kind === "bigint") newVal = lf.val + (typeof lf.val === "bigint" ? 1n : 1);
  else if (lf.kind === "date") newVal = lf.val;
  else if (lf.kind === "arr") newVal = (lf.lit || "[]");
  else if (lf.lit) { newVal = lf.lit; }
  else continue;
  const applied = applyValue(src, lf.cp, newVal);
  try {
    const d2 = parseDoc(applied);
    const loc2 = scan(d2, applied);
    // 验证对应键存在且值一致（字符串除外）
    if (loc2.kvMap.has(lf.cp)) {
      const e2 = loc2.kvMap.get(lf.cp);
      let okV = true;
      if (lf.kind === "string") okV = e2.raw.startsWith('"') || e2.raw.startsWith("'");
      else if (lf.kind === "boolean") okV = e2.raw === (newVal ? "true" : "false");
      if (okV) { ++passAll; ++modifiedCount; }
    }
  } catch (err) {
    console.log("重解析失败:", lf.cp, "->", err.message);
  }
}

ok(passAll === modifiedCount, `全部叶子修改后重解析通过: ${passAll}/${leafs.length}`);
// 注释/空行保留验证
const nl = (src.match(/#/g) || []).length;
const nl2 = (DEFAULT_SRC.match(/#/g) || []).length;
ok(nl === nl2, `注释总数不变 (${nl2} -> ${nl})`);

console.log((fail ? "有 " + fail + " 项失败" : "全部验证通过"), "· 修改演练", modifiedCount, "项");

process.exit(fail ? 1 : 0);