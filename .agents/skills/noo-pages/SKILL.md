---
name: noo-pages
description: Noochemist 个人主页（GitHub Pages）多仓库状态检查与自动部署推送。当用户提到「查看我的个人主页状态」「个人主页状态」「查看GitHub Pages状态」，或要求推送/更新/重新部署个人主页网站时使用。管理 zsdiary(diary)、Noogo_theme(HugoMedia)、Noochemist 三个本地仓库及其 github/gitcode/gitee 远程同步。
---

# noo-pages — 个人主页状态与部署

本项目（Noochemist 个人博客）是一个 GitHub Pages 自动部署体系，包含 4 个仓库：

| 本地路径 | 仓库 | 角色 |
|---|---|---|
| `~/zscodes/zsdiary` | diary（私有） | 文章内容源，`Blog/` 以 Hugo module 挂载到 Noochemist |
| `~/zscodes/Noogo_theme` | Noogo_theme | Hugo 主题集合仓库，`HugoMedia/` 为其子目录（subtree 推送到 GitHub HugoMedia 仓库） |
| `~/zscodes/Noochemist` | Noochemist | GitHub Pages 站点仓库（本项目），以 submodule 引入 HugoMedia 主题 |

自动化链路（均已配好，不要手动改动 Workflow）：

- diary push → Actions 通知 Noochemist 拉取更新 Pages
- Noogo_theme push → Actions 自动 subtree push HugoMedia，并通知 Noochemist 拉取更新 Pages
- Noochemist push → Actions 拉取 diary 与 HugoMedia，更新 GitHub Pages

每个仓库都有 `github`、`gitcode`、`gitee` 三个远程（备份同步），推送时三个都要推。

## 脚本

一切可脚本化的操作都用脚本完成：

```
python3 .agents/skills/noo-pages/scripts/noo-pages.py -s   # 检查 3 个仓库状态
python3 .agents/skills/noo-pages/scripts/noo-pages.py -u   # 并行推送有更新的仓库
python3 .agents/skills/noo-pages/scripts/noo-pages.py -u -m "提交信息"   # 提交时指定信息
python3 .agents/skills/noo-pages/scripts/noo-pages.py -d   # 仅推送 Noochemist，触发重新部署 Pages
python3 .agents/skills/noo-pages/scripts/noo-pages.py -h   # 帮助
```

推送并行执行：仓库间、同仓库的三个远程间都并行（任一仓库 push 都会触发 Actions 重新构建网站，无先后依赖）；提交环节仍按上方表格顺序依次进行。

## 工作流程

### 状态查询（口令：查看我的个人主页状态 / 个人主页状态 / 查看GitHub Pages状态）

1. 运行 `noo-pages.py -s`。
2. 脚本以三栏表格输出（仓库 | 提交状态 | 未提交改动），不含建议栏；据此向用户汇报三个仓库的状态，**下一步动作建议由模型根据状态自行给出**，不要等待脚本输出建议。
3. 只报告与建议，不主动执行提交或推送。

### 推送更新网站

1. 先运行 `-s` 确认状态。
2. **按照项目 AGENTS.md §3.3 的约定，推送属于需要确认的动作：先向用户说明将要提交/推送的内容，得到确认后再执行。**
3. 有未提交改动时，与用户确认提交信息后运行 `-u -m "<信息>"`；脚本会依次提交，并并行推送所有仓库的远程（仓库间与仓库内远程均并行）。注意 `-m` 对所有仓库使用同一条提交信息；需要按仓库定制提交信息时，先分别 `git commit` 各仓库，再运行 `-u` 推送。
4. 仅需让 Pages 重新构建（无内容变化）时用 `-d`。
5. 推送完成后提示用户：GitHub Pages 由 Noochemist 仓库的 Actions 自动拉取 diary 与 HugoMedia 并部署，可到仓库 Actions 页查看进度；gitee/gitcode 为备份同步，Pages 仅在 GitHub 上部署。

## 注意事项

- 不要修改各仓库的 `.github/workflows` 与远程配置，它们已配好。
- HugoMedia 是 Noogo_theme 的子目录，由 Actions 负责 subtree push，不要本地直接推送 `hugomedia_*` 远程。
- 脚本遇到「落后远程」「未提供提交信息」等情况会跳过并提示，按提示先处理再重跑。
