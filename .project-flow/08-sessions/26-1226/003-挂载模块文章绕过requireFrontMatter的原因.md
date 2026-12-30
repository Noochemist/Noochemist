---
session_id: "003-挂载模块文章绕过requireFrontMatter的原因"
project_root: "/Users/schore/zscodes/Noochemist"
agent: "CodeBuddy"
git_branch: "main"
git_commit: "b38ab03"
changes: []
---

# 挂载模块文章绕过 requireFrontMatter 的原因

- **时间**：2026-12-26T22:14:52
- **模型**：Tencent Hunyuan Hy
- **耗时**：00:04:30

### 用户输入

"在取消了挂载注释，模块里的文章也加载了进来，为什么这些文章好多没有Front Matter也显示呢？目前测试content文件夹下面的实际文章可以受require front matter这个变量来控制，然而挂载的文章好像不能，分析一下原因。"

### 模型输出

根因在 `themes/HugoMedia/layouts/_partials/content/has-front-matter.html`：它用 `os.ReadFile .Filename` 读原始文件首段，判断 trim 后是否以 `---`/`+++`/`{` 开头；`$has` 初值为 `true`，只有 `$raw` 非空且前缀不匹配时才置 `false`（读取失败保守放行）。

`os.ReadFile` 按「项目根 → 各模块根 → 统一文件系统 content 目录」解析**相对路径**，不解析项目根外的绝对路径。本地文章 `.Filename` 为 `/Users/schore/zscodes/Noochemist/content/zh-hans/...`，位于项目根内可被读取；挂载模块文章 `.Filename` 为 `/Users/schore/zscodes/zsdiary/Blog/...`（项目根外），`os.ReadFile` 返回空字符串，于是 `$raw` 为空、跳过前缀判断、`$has` 保持 `true`，所有挂载文章都被当成有 front matter，绕过过滤。

调试实证：本地文章 rawlen=297/2831，挂载文章 rawlen=0；`.Params` 显示无 front matter 的挂载文章仅含 Hugo 自动注入的 `draft:false`、`iscjklanguage:false`；把路径改成相对模块根 `Blog/articles/...` 后 `os.ReadFile` 成功读到 1329/4418 字节。`[security.os] allow` 与 `content/.Path` 均无效。

修复方向（未改用户文件）：修改主题 `has-front-matter.html`，不能用绝对路径 `.Filename` 直接喂 `os.ReadFile`；可改用页面 `.Params` 判断（排除 Hugo 注入的 `draft`/`iscjklanguage` 后是否还有其它键），或把 `.Filename` 转为相对对应模块根/项目根的路径再读。

### 改动文件

无

### 验证结果

- 通过临时覆盖 `layouts/_partials/content/has-front-matter.html` 输出 `warnf` 调试信息确认 rawlen 差异；对照 Hugo 官方文档 `os.ReadFile` 路径解析规则；三个临时诊断文件已用 `safe-rm` 清理，恢复原状。

### 遗留问题

- 未修改主题 partial，等用户决定是否采用 `.Params` 或相对路径方案修复。

### 下一步

- 用户选定方案后修改 `themes/HugoMedia/layouts/_partials/content/has-front-matter.html` 并构建验证。
