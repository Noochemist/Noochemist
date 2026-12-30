# Hugo Modules 与 TOML 配置

- **中文**：Hugo 模块与 TOML 配置
- **English**：Hugo Modules and TOML Configuration

## 类型

静态站点生成器（Static Site Generator）的模块化依赖与配置机制。

## 用途

- **Hugo 模块（Hugo Modules）**：基于 Go Modules（`go.mod` / `go.sum`）管理站点依赖的主题与内容模块，支持 `replacements` 把模块路径映射到本地目录。
- **模块挂载（Module Mounts）**：通过 `[[module.mounts]]` 与 `[[module.imports.mounts]]` 把各来源目录映射到站点统一文件系统（Unified File System / Hugofs）的目标路径。
- **TOML 配置**：Hugo 默认配置格式，使用 `[table]` 与 `[[array-of-tables]]` 组织层级。

## 在本项目中的角色

- 站点 `go.mod` 声明 `module github.com/noochemist/noochemist` 并 `require github.com/noochemist/diary`；`hugo.toml` 以 `replacements = 'github.com/noochemist/diary -> ../../zsdiary'` 指向本地 `zsdiary`，再用 `[[module.imports.mounts]]` 挂载其 `Blog/articles`、`Blog/diary`。
- 多语言采用不同 `contentDir`：`content/zh-hans`、`content/en`。
- 主题 `themes/HugoMedia` 以 git submodule 形式引入，通过顶层 `theme = "HugoMedia"` 启用。

## 关键要点

1. `go.mod` 存在即进入 Hugo Modules 模式；`theme` 与 `[[module.imports]]` 都走模块加载路径。
2. TOML 表作用域：进入 `[table]` 后所有裸键归属该表，直到新表头；`theme` 这类顶层键必须写在任何表头之前。
3. TOML 表数组归属：`[[module.imports.mounts]]` 归属于最近一个 `[[module.imports]]`，声明顺序直接决定挂载归属；给模块显式声明 mounts 会取代其默认 mounts（layouts/assets/static/i18n/archetypes）。
4. 模板函数 `os.ReadFile` 按「项目根 → 各模块根 → 统一文件系统 content 目录」解析相对路径，不解析项目根外绝对路径，符号链接视为不存在。
5. 命令行 `-t <Theme>` 直接按主题方式加载目录，绕开配置文件里的模块/TOML 归属问题。

## 关联

- 官方文档：<https://gohugo.io/functions/os/readfile/>、<https://gohugo.io/content-management/multilingual/>、<https://gohugo.io/hugo-modules/>
- 来源会话：26-1226-001、26-1227-001、26-1227-002
