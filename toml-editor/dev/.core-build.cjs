"use strict";
const fs = require("fs");
const path = require("path");

const DIR = __dirname;
const TEMPLATE = path.join(DIR, ".app-final.html");
const LIB = "/tmp/jtoml-check/node_modules/smol-toml/dist/index.cjs";
const TOML_SRC = path.join(DIR, "hugo.toml");
const OUT = path.join(DIR, "..", "hugo.toml.html");

function must(cond, msg) { if (!cond) { console.error("FAIL: " + msg); process.exit(1); } }

const lib = fs.readFileSync(LIB, "utf8");
const toml = fs.readFileSync(TOML_SRC, "utf8");

must(!lib.includes("</script"), "库包含 </script，无法安全内嵌");
must(!lib.includes("<!--"), "库包含 HTML 注释标记");
must(!toml.includes("</script"), "TOML 包含 </script，无法安全内嵌");
must(!toml.includes("<!--"), "TOML 包含 HTML 注释标记");

let html = fs.readFileSync(TEMPLATE, "utf8");

must(html.includes("<!--__SMOL_LIB_RAW__-->"), "模板缺少库占位符");
must(html.includes("<!--__DEFAULT_TOML__-->"), "模板缺少 TOML 占位符");

html = html.replace("<!--__SMOL_LIB_RAW__-->", lib);
html = html.replace("<!--__DEFAULT_TOML__-->", toml);

fs.writeFileSync(OUT, html, "utf8");
console.log("OK -> " + OUT + "  (" + (fs.statSync(OUT).size / 1024).toFixed(1) + " KB)");