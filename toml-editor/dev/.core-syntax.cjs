"use strict";
const fs = require("fs");
const path = require("path");

const FILE = path.join(__dirname, "..", "hugo.toml.html");
const html = fs.readFileSync(FILE, "utf8");

// 提取所有 <script>（无 type=text/plain 的）
const scripts = html.match(/<script>([\s\S]*?)<\/script>/g) || [];
let fail = 0;
scripts.forEach((sc, i) => {
  const code = sc.replace(/^<script>/, "").replace(/<\/script>$/, "");
  try {
    // 用 node 严格语法检查（不执行，仅解析）
    new (require("vm").Script)(code, { filename: "script_" + i + ".js" });
    console.log("script[" + i + "] 语法 OK, 长度", code.length);
  } catch (e) {
    ++fail;
    console.error("script[" + i + "] 语法错误:", e.message);
  }
});

// 再验证 defaultToml 中不含 </script
const mDef = html.match(/<script id="defaultToml" type="text\/plain">([\s\S]*?)<\/script>/);
if (mDef && mDef[1].includes("</script")) { ++fail; console.error("defaultToml 包含 </script"); }
console.log(fail ? "校验失败 " + fail : "全部脚本语法校验通过");
process.exit(fail ? 1 : 0);