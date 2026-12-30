---
session_id: "002-requireFrontMatter开启后两篇文章只显示一篇的原因排查"
project_root: "/Users/schore/zscodes/Noochemist"
agent: "CodeBuddy"
git_branch: "main"
git_commit: "b38ab03"
changes: []
---

# requireFrontMatter 开启后两篇文章只显示一篇的原因排查

- **时间**：2026-12-26T22:02:04
- **模型**：Tencent Hunyuan Hy
- **耗时**：00:03:10

### 用户输入

"目前项目下的文件已到了 zh-hans/. 配置文件里设置了requireFrontMatter=true, 而现在有两篇文章含有Front matter，为什么网站里面只显示一篇？"

### 模型输出

`requireFrontMatter = true` 位于 `[params.features]`，是 HugoMedia 主题级参数，由 `themes/HugoMedia/layouts/_partials/content/list-pages.html` 调用 `has-front-matter.html` 过滤无 front matter 的文章（按原始文件 trim 后是否以 `---` / `+++` / `{` 开头判定）。6 个 MD 中 4 个无 front matter 被过滤，剩 2 篇候选：

- `content/zh-hans/thoughts/xinxinglilun.md`：`draft: false`、有 title，正常显示。
- `content/zh-hans/thoughts/2026.10.15.终极信息屏蔽.md`：`draft: true`、`title: ""`，Hugo 默认不输出草稿，所以网站只显示 1 篇。

验证：`hugo list all` 列出 6 条、`hugo list drafts` 列出该草稿；`public/index.html` 仅含 `Hugo博客Markdown源文件格式`；带主题构建时 `-D` 比默认多 3 页（草稿页及其分类/标签页）。

修复：把该文章 `draft` 改为 `false` 并补上非空 `title`（同时 `tags`/`categories` 含空字符串项建议清理）；或用 `hugo server -D` 临时预览草稿。另注意 `hugo.toml` 中 `theme` 与 `[[module.imports]]` 均注释，主题需通过 `-t HugoMedia` 或恢复 `[module.imports]` 才能自动加载。

### 改动文件

无

### 验证结果

- `hugo list all` / `hugo list drafts`、`public/index.html` 标题检索、`hugo -t HugoMedia` 与 `hugo -t HugoMedia -D` 构建对比，均支持上述结论。

### 遗留问题

- 未改用户文章与配置，等用户确认是否把草稿发布及补齐 title。

### 下一步

- 用户修改 `draft`/`title` 后重新构建确认两篇均显示。
