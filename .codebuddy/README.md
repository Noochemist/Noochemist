# .codebuddy/：可直接拷到别的项目的配置

这个目录设计的用法是**整目录复制**：拷到任何项目根目录下即可生效，不依赖本项目特有的东西。
唯一的约定是：

> **只有 `records/` 是产物，其余都是配置。**
> 复制到新项目时，`records/` 应当整体删掉；删掉后不会丢任何说明或脚本，运行时会自动重建。

## 目录职责

| 路径 | 性质 | 拷贝时 | 说明 |
| --- | --- | --- | --- |
| `settings.json` | 配置 | 保留 | 注册 3 个 Hook，命令用 `$CODEBUDDY_PROJECT_DIR` 相对定位，跨项目可直接用 |
| `rules/` | 配置 | 保留 | 项目协议（自动生效的规则），内容按需自行增删 |
| `hooks/` | 代码 | 保留 | `archive_transcript.py`（归档）、`approval_watch.py`（旁路监听）、`approval_watch_boot.py`（自愈） |
| `scripts/` | 代码 | 保留 | `append_session.py`（会话日志）、`sync_index.py`（重建索引）、`check_consistency.py`（一致性检查）；配套项目文档体系使用，用不上可以不管 |
| `skills/` | 配置 | 保留 | 本地技能包 |
| `docs/` | 文档 | **保留** | 人工文档：产物说明与脚本用法见 [docs/README.md](docs/README.md) |
| `records/` | **产物** | **删除** | 对话归档、监听状态、PID、锁；见 [docs/README.md](docs/README.md) |

`docs/` 刻意不放在 `records/` 下——因为 `records/` 会被整体删除，文档不能跟着消失。

## 拷贝到新项目的步骤

```bash
cp -R /path/to/old/.codebuddy /path/to/new/project/
safe-rm -r /path/to/new/project/.codebuddy/records   # 产物属于旧项目，必须删
```

1. 删 `records/`：里面是**旧项目**的对话归档（`round_meta.cwd` 指向旧项目）、监听进程的 PID 与锁，
   跨项目复用会串味（记录写错项目、会话 id 冲突）。
2. 开一个新会话：`SessionStart` 会自动拉起监听进程、重建 `records/runtime/`。

Hook 只依赖 `.codebuddy/` 自身与客户端日志，不依赖项目里其它目录结构。

## 删掉 `records/` 之后会发生什么

- `records/<YY-MMDD-hh.mm>-<会话标题>-<哈希前8位>/`：`Stop` / `SessionEnd` 时会重新创建会话文件夹，每轮问答写一个文件，默认 Markdown（YAML Front Matter + 正文），可用 `--format jsonl` 切换（历史对话留在客户端，不会被重放）。旧版平铺的 `records/conversations/` 继续保留只读兼容。
- `records/runtime/`：`SessionStart` 重建 `watch.pid` / `watch.out`，`Stop` 重建 `state/`。
- 归档水位（`state/*.json`）丢失只会导致「重扫一遍自家归档」，不会重复写入对话内容。

## 运行依赖

| 依赖 | 用途 | 缺失后果 |
| --- | --- | --- |
| `python3`（3.9+） | 全部 Hook 与脚本 | Hook 直接退出，会话不受影响 |
| `ps` / `os.kill` / `fcntl.flock` | 监听进程自愈与并发锁 | 退化为「每次会话都启动一个监听」或「无锁追加」 |
| `afplay`（macOS） | 播放提示音 | 静默，其余功能正常 |
| `safe-rm`（可选） | 删除进回收站 | 仅影响「删除约定」这条规则，可改用 `trash` |
| CodeBuddy 客户端日志 | `approval_watch.py` 的数据源 | 找不到日志就只提示 `log not found`，不响铃 |

## 复制后自检

```bash
# 1) 配置能被解析、只注册三个事件
python3 -c "import json;print(sorted(json.load(open('.codebuddy/settings.json'))['hooks']))"

# 2) 归档脚本可独立运行（不依赖客户端）
printf '{"session_id":"smoke","cwd":"%s","hook_event_name":"SessionEnd"}' "$PWD" \
  | python3 .codebuddy/hooks/archive_transcript.py --mode conversation

# 3) 监听进程自愈：第一次 start/adopt，第二次应当是 reuse
printf '{"hook_event_name":"SessionStart","cwd":"%s"}' "$PWD" \
  | python3 .codebuddy/hooks/approval_watch_boot.py
```

## 已知的跨项目陷阱（都已处理）

- **监听进程误复用**：早期只比对文件名 `approval_watch.py`，拷贝到新项目后会「接管」旧项目的监听进程，
  导致新项目的 `approvals.jsonl` 永远没人写。现在按**完整脚本路径**匹配。
- **PID 文件残留**：`watch.pid` 里的 PID 可能被新项目的其他进程复用 → 会校验命令行，不匹配就重新启动。

## 全局 watcher：暂不做

现在每个项目各起一个 `approval_watch.py --follow`（实测常驻内存约 11.5 MB），
按项目路径区分，互不干扰。可选的替代方案是**一个全局 watcher**：只常驻一个进程，
按当前 workspace/会话把事件路由到对应项目的 `records/runtime/approvals.jsonl`。

为什么先不做：

- **路由是额外的状态**：一个进程要同时知道「现在哪个项目在前台」「该写哪个项目的 records」，
  这需要跨项目发现配置、维护项目列表，出错时很难排查是「没监听」还是「路由错了」；
- **写错项目的代价高**：`approvals.jsonl` 是覆盖写，一旦路由错，两个项目的记录会互相踩；
- **收益有限**：每个进程只做「跟几个日志文件 + 命中正则时响一声」，内存约 11.5 MB、
  CPU 基本空闲（日志解析只在有新行时发生），多开几个的代价可以接受。

什么时候值得再做：同时打开的项目多到十几个、或内存明显吃紧时再上全局路由；
届时优先做「全局进程 + 每个项目一个只读 record 写入口」，而不是让一个进程直接写多份状态。

结论：多项目下**各起一个 watcher**，不做全局 watcher；触发条件（十几个项目 / 内存吃紧）出现再回到上面的替代方案。
本节即为该决定的完整说明，不依赖本项目外的任何文档。
