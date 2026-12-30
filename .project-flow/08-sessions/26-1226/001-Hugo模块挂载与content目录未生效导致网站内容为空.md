---
session_id: "001-Hugo模块挂载与content目录未生效导致网站内容为空"
project_root: "/Users/schore/zscodes/Noochemist"
agent: "CodeBuddy"
git_branch: "main"
git_commit: "b38ab03"
changes: []
---

# Hugo 模块挂载与 content 目录未生效导致网站内容为空

- **时间**：2026-12-26T21:42:42
- **模型**：Tencent Hunyuan Hy
- **耗时**：00:04:10

### 用户输入

"这是一个Hugo博客网站，采用Hugo modules挂载文章内容，帮我查看一下，现在设置了挂载，并且在项目下的Content文件夹也复制了一些MD文件，为什么网站运行是空的？"

### 模型输出

网站主题与构建本身正常（`public/index.html` 已生成），为空的是文章列表：`hugo list all` 只有表头、0 条页面。原因有三层：

1. 主因：`hugo.toml` 采用「不同语言不同 contentDir」（`[languages.zh-hans] contentDir = "content/zh-hans"`、`[languages.en] contentDir = "content/en"`），`hugo config mounts` 显示项目只挂载了这两个目录到 `content`；而复制的 6 个 MD 位于 `content/thoughts/`，不在任何生效挂载内，Hugo 完全不读取。
2. 模块挂载未生效：`[[module.imports]]` 两行均被注释，`[[module.imports.mounts]]` 脱离 import 独立存在，导致 `github.com/noochemist/diary`（replacement 指向 `/Users/schore/zscodes/zsdiary`）没有任何 mounts。实测即使取消注释 import，未嵌套的 mounts 仍为 `mounts: null`；把 mounts 嵌套进 `[[module.imports]]` 后，`hugo list all` 出现 24 条页面。
3. 内容本身问题：`content/thoughts/` 6 个 MD 中仅 `xinxinglilun.md`（draft: false）与 `2026.10.15.终极信息屏蔽.md`（draft: true）有 front matter，其余 4 个缺少 YAML front matter，挂载后也只生成无标题页面；草稿默认不输出。

修复建议（未改动用户文件）：本地文章移入 `content/zh-hans/thoughts/` 或新增主项目 `[[module.mounts]]`（带 `sites.matrix.languages`）并补齐 front matter；模块文章则启用 `[[module.imports]] path = 'github.com/noochemist/diary'` 并将两个 `[[module.imports.mounts]]` 嵌套在其内部。另提示 `hugo.dev.toml` 的 replacement 指向不存在的 `../diary` 且多行字符串未闭合，Hugo 开发环境实际加载的是 `hugo.development.toml`，故该文件当前未被自动加载。

### 改动文件

无

### 验证结果

- `hugo config mounts`：项目仅挂载 `content/zh-hans`、`content/en`；外部模块未出现。
- `hugo list all`：0 条页面。
- 临时叠加配置验证：挂载 `content/thoughts` 后识别 6 条（1 条草稿、4 条无标题）；嵌套式 `[[module.imports.mounts]]` 后模块挂载生效并识别 24 条。三个临时诊断 TOML 已用 `safe-rm` 清理。

### 遗留问题

- 未修改 `hugo.toml`，等用户确认采用本地 content 还是模块挂载方案后再实施。
- `.project-flow/` 仍处于模板未初始化状态（按 `AGENTS.md` §2 应由用户执行 `python3 .project-flow/.scripts/project_init.py`）。

### 下一步

- 用户选定内容来源方案后修改 `hugo.toml` / 补齐 front matter，再用 `hugo config mounts` 与 `hugo list all` 验证。
