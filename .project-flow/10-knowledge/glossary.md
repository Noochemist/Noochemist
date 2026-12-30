<!--
示例（仅用于说明填写方式，填写后删除本注释块）：

# 术语对照（Glossary）

> 更新于：2026-12-26

| 中文 | English | 定义 | 来源会话 |
|---|---|---|---|
| 用户 | User | 使用系统的人或账号 | 26-1212-明确需求 |
-->

# 术语对照（Glossary）

> 更新于：2026-12-26

| 中文 | English | 定义 | 来源会话 |
|---|---|---|---|
| 模块挂载 | Module Mounts | Hugo Modules 中把来源目录映射到站点统一文件系统目标路径的声明 | 26-1226-001 |
| 表数组 | Array of Tables | TOML 中以 `[[...]]` 声明的数组元素，后续子表/子数组归属于最近的元素 | 26-1227-001 |
| 顶层键 | Top-level Key | 位于任何 `[table]` / `[[array]]` 表头之前的 TOML 根级键 | 26-1227-002 |
| 内容目录 | Content Directory (`contentDir`) | 语言级配置，指定该语言内容所在的本地目录 | 26-1226-001 |
| 前置元数据 | Front Matter | Markdown 文件头部以 `---`/`+++`/`{` 起始的元数据块 | 26-1226-002 |
| 草稿 | Draft | front matter 中 `draft: true` 标记，默认构建与服务跳过，`-D` 可包含 | 26-1226-002 |
| 统一文件系统 | Unified File System (Hugofs) | Hugo 合并所有 mounts 后呈现的虚拟文件系统 | 26-1227-001 |
| 站点矩阵 | Sites Matrix | mounts 的 `sites.matrix` 限定挂载在哪些语言/版本/角色下生效 | 26-1226-001 |
| 模块替换 | Replacement | `go.mod` 模块路径到本地目录的映射，供 Hugo Modules 解析依赖 | 26-1227-001 |
