# `records/`：Hook 产物与归档脚本使用说明

`records/` 是 `.codebuddy/` 里**唯一的产物目录**：整体删除不会丢任何配置或文档，
下一次 `SessionStart` / `Stop` / `SessionEnd` 会自动重建（见上层 [README](../README.md)）。
本文件放在 `docs/` 而不是 `records/` 里，就是为了在「拷贝到新项目、顺手删掉 records」时不被一起删掉。

---

## 1. 目录结构

```text
.codebuddy/records/
├── <YY-MMDD-hh.mm>-<会话标题>-<哈希前8位>/   # 人读：一个会话一个文件夹
│   ├── <YY-MMDD-hh.mm>-<问答标题前15字>.md      # 每轮问答一个文件（默认 Markdown）
│   └── ...
├── conversations/     # 旧版平铺归档（只读兼容，新轮次不再写入此处）
└── runtime/           # 程序读写，人不看
    ├── approvals.jsonl
    ├── watch.pid
    ├── watch.pid.lock
    ├── watch.out
    ├── state/         # 增量状态与并发锁
    │   ├── <session_id>.json
    │   └── <session_id>.lock
    ├── raw/           # --mode full 全量归档 <session_id>.jsonl
    └── answers/       # --mode final 结论快照 <session_id>.jsonl
```

命名规则：

- 会话文件夹：`YY-MMDD-hh.mm` 取会话首轮提问的本地时间，标题取首轮提问前 20 字，哈希为 `md5(session_id)[:8]`；
- 问答文件：`YY-MMDD-hh.mm` 取该轮提问的本地时间，标题取该轮提问前 15 字；同名时追加 `-2`、`-3` 后缀；
- 会话归属以文件夹名尾部哈希段为准，标题只作人类可读后缀；`runtime/state/<session_id>.json` 的 `folder` 字段存文件夹名；
- 扩展名 `.md` 或 `.jsonl` 由输出格式决定（默认 `.md`）。

> 目录名刻意不用 `logs`：仓库 `.gitignore` 里有 `logs/` 通配规则，
> 叫这个名字的目录会被整体忽略，对话归档就进不了版本库。

---

## 2. 脚本用法

脚本位置：`.codebuddy/hooks/archive_transcript.py`。完整帮助直接运行：

```bash
python3 .codebuddy/hooks/archive_transcript.py --help
```

### 2.1 命令行参数

| 参数 | 取值 | 默认 | 说明 |
|---|---|---|---|
| `--mode` | `full` / `final` / `conversation` | `full` | `full` 保留全部消息与内容块；`final` 只写每轮最终结论；`conversation` 一个会话一个文件夹、每轮问答一个文件 |
| `--format` | `markdown` / `jsonl` | `markdown` | **仅作用于 `conversation`**。`markdown` 写 YAML Front Matter + 正文；`jsonl` 每行一个 JSON 对象。`full` / `final` 是程序读的快照，始终为 JSONL |
| `--scope` | `all` / `last` | `all` | 归档全部轮次或仅最后一轮（本轮） |
| `--with-prompt` | 开关 | 关 | `final` 模式下额外写每轮用户提问（已剥离注入标签） |
| `--max-chars` | 整数 | `0` | 单条文本字符上限，`0` 表示不截断 |
| `--rebuild-all` | 开关 | 关 | 批量重建：扫描当前 workspace 全部历史会话，丢弃旧文件夹与 state 水位后按当前格式全量重写；不读 stdin |

未知参数会被忽略，避免 Hook 运行器附加参数导致失败。

### 2.2 环境变量

| 变量 | 作用 | 默认 |
|---|---|---|
| `CODEBUDDY_PROJECT_DIR` | 项目根目录，用于定位归档目录 | 无（回退到 payload 的 `cwd`） |
| `CODEBUDDY_ARCHIVE_DIR` | 覆盖归档根目录 | `<project>/.codebuddy/records` |
| `CODEBUDDY_HISTORY_ROOT` | 覆盖客户端历史根目录 | macOS：`~/Library/Application Support/CodeBuddyExtension/Data` |
| `CODEBUDDY_ARCHIVE_FORMAT` | 默认输出格式 `jsonl` / `markdown` | `markdown`（`--format` 优先） |

优先级：`--format` > `CODEBUDDY_ARCHIVE_FORMAT` > 内置默认 `markdown`。

### 2.3 典型示例

```bash
# 1) Hook 默认调用：Stop / SessionEnd 触发，输出 Markdown
python3 .codebuddy/hooks/archive_transcript.py --mode conversation

# 2) 显式输出 JSONL
python3 .codebuddy/hooks/archive_transcript.py --mode conversation --format jsonl

# 3) 只归档最后一轮，截断到 2000 字
python3 .codebuddy/hooks/archive_transcript.py --mode conversation --scope last --max-chars 2000

# 4) 从 stdin 传 Hook payload（自检用）
printf '{"session_id":"smoke","cwd":"%s","hook_event_name":"SessionEnd"}' "$PWD" \
  | python3 .codebuddy/hooks/archive_transcript.py --mode conversation

# 5) 临时目录烟测，不污染真实产物
CODEBUDDY_ARCHIVE_DIR=/tmp/archive-test CODEBUDDY_HISTORY_ROOT=/tmp/history \
  python3 .codebuddy/hooks/archive_transcript.py --mode conversation --format jsonl

# 6) 把当前项目所有历史会话按新格式全量重建（手工整理历史用）
python3 .codebuddy/hooks/archive_transcript.py --rebuild-all

# 7) 同上但输出 JSONL
python3 .codebuddy/hooks/archive_transcript.py --rebuild-all --format jsonl
```

脚本退出码恒为 `0`；归档失败只向 stderr 打印 `archive skipped: ...`，绝不阻塞会话。

### 2.3.1 为什么不能直接跑 `--mode conversation` 整理历史

`--mode conversation` 是给 Hook 用的：它从 **stdin** 读一段 JSON payload，从中取 `session_id`
与 `transcript_path` 才知道要归档哪个会话。手工执行时 stdin 为空，脚本拿不到会话标识，
旧版本会写出一个 `missing` 标记文件（`records/<时间>-missing-<哈希>/`），看起来"执行成功了"
（`{"continue": true, "suppressOutput": true}`），实际什么都没归档。

现在空 payload 只会打印提示、不再建垃圾文件。要把历史会话全部整理成新格式，必须用
`--rebuild-all`：它扫描当前 workspace 的全部历史会话，丢弃旧文件夹与 state 水位后全量重写。

> `--rebuild-all` 会删除同会话的旧新格式文件夹并重建，但**保留**旧版平铺 `conversations/*.jsonl`
> 和客户端历史；它按当前 `--format` 输出，默认 Markdown。

### 2.4 Hook 配置

`.codebuddy/settings.json` 注册三个 Hook：

| 事件 | 命令 | 触发时机 |
|---|---|---|
| `SessionStart` | `approval_watch_boot.py` | 新会话开始（每个会话一次） |
| `Stop` | `archive_transcript.py --mode conversation` | Agent 完成响应时 |
| `SessionEnd` | `archive_transcript.py --mode conversation` | 会话切换 / 删除 / 清空时 |

`Stop` 与 `SessionEnd` 的归档命令没有指定 `--format`，因此使用默认 **Markdown**。
要改为 JSONL，可改 `settings.json` 里的命令加 `--format jsonl`，或设置 `CODEBUDDY_ARCHIVE_FORMAT=jsonl`。

---

## 3. 输出格式详解

### 3.1 Markdown（默认）

每轮问答一个 `.md` 文件：YAML Front Matter 存放 JSONL 中的相关变量，正文放用户输入与模型输出。

```markdown
---
type: "round_meta"
session_id: "17d3ab28d25945e7bb0f3990240f2567"
session_hash: "bd9eea93"
round: 3
ts: "2026-12-20T01:00:00.000Z"
title: "查一下 Hook 是否有起作用"
cwd: "/Users/schore/zscodes/01.learn/02-openspec"
source_path: "/Users/schore/Library/Application Support/.../index.json"
format: "codebuddy-history-index"
mode: "conversation"
scope: "all"
handler: "archive_transcript.py"
model: "Hy4 flash"
user_chars: 158
assistant_chars: 2048
archived_at: "2026-12-20T09:00:00+08:00"
---

## 用户输入

查一下 Hook 是否有起作用……

## 模型输出

结论：Hook 正常工作……
```

Front Matter 变量来源：

| Front Matter 字段 | 来源 |
|---|---|
| `type` / `session_id` / `session_hash` / `round` / `ts` / `title` | JSONL 首行 `round_meta` |
| `cwd` / `source_path` / `format` / `mode` / `scope` / `handler` | JSONL 首行 `round_meta` |
| `model` / `user_chars` | JSONL `user` 行的 `model` / `chars` |
| `assistant_model` / `assistant_chars` | JSONL `assistant` 行的 `model` / `chars` |
| `archived_at` | 写入时的本地时间 |

序列化规则：字符串用 JSON 转义后写入（JSON 字符串是合法 YAML 字符串），整数 / 布尔 / `null` 直接写；不引入 PyYAML 依赖。
正文以固定标题 `## 用户输入` / `## 模型输出` 分隔，脚本扫描时据此判断该轮是否已有回答。

### 3.2 JSONL

每轮问答一个 `.jsonl` 文件，每行一个 JSON 对象：

```json
{"type": "round_meta", "session_id": "...", "session_hash": "...", "round": 3, "ts": "...", "title": "...", "cwd": "...", "source_path": "...", "format": "...", "mode": "conversation", "scope": "all", "handler": "archive_transcript.py"}
{"type": "user", "round": 3, "ts": "...", "model": "...", "chars": 158, "text": "..."}
{"type": "assistant", "round": 3, "ts": "...", "model": "...", "chars": 2048, "text": "..."}
```

### 3.3 混存与切换

同一个会话文件夹里可以同时存在 `.md` 与 `.jsonl`：扫描时按文件名中的轮次时间排序，
以 `round` 归并统计，不会重复归档。中途切换 `--format` 时，新轮次用新格式写入，旧文件不动。
补写回答时按**目标文件既有格式**追加：Markdown 追加 `## 模型输出` 段，JSONL 追加 `assistant` 行。

---

## 4. 增量与补写机制

- **指纹快路径**：`runtime/state/<session_id>.json` 记录源 `index.json` 的 mtime 与大小；两者都没变就直接返回，零读取正文。
- **最后一轮扣住**：`Stop` 触发时模型的回答可能还没写进历史索引；这一轮先不写、水位也不推进，等下次带着回答一起写。
- **缺回答补写**：扫描自家归档发现「有 user、缺 assistant」的轮次时，从历史索引取正文补一行到对应文件；仅在新文件夹结构内生效，旧平铺归档不改写。
- **并发锁**：同一 session_id 用 `flock` 串行化 `Stop` / `SessionEnd` 的「读状态 → 写文件 → 写状态」，等锁超时降级为无锁，不阻塞会话。

---

## 5. 文件清单

| 文件 | 写入方 | 读的人 | 作用 |
| --- | --- | --- | --- |
| `<会话文件夹>/*.md` | `hooks/archive_transcript.py --mode conversation`（默认） | 人 | 每轮问答：YAML Front Matter + 用户输入 / 模型输出正文 |
| `<会话文件夹>/*.jsonl` | `hooks/archive_transcript.py --mode conversation --format jsonl` | 人 / 程序 | 每轮问答：`round_meta` / `user` / `assistant` 三类行 |
| `approvals.jsonl` | `hooks/approval_watch.py` | 排错时偶尔看 | 「等待你确认」事件的**覆盖写**快照，只保留最新一条（`event` / `reason` / `tool` / `sound` / `muted`）；不追加，所以不会随历史变大。`reason` 以 `_stale` 结尾表示信号晚到，`muted` 为 `stale` / `true` 时都没发声 |
| `watch.pid` | `hooks/approval_watch_boot.py` | 程序 | 旁路监听进程 PID，供下次 `SessionStart` 判断复用 / 接管 / 重启 |
| `watch.pid.lock` | `hooks/approval_watch_boot.py` | 程序 | `flock` 用的空锁文件，保证并发会话只拉起一个监听 |
| `watch.out` | 监听进程 stdout/stderr | 排错时看 | 空文件表示没有报错；出现 `log not found` 说明监听失败 |
| `state/<session_id>.json` | `hooks/archive_transcript.py` | 程序 | 增量缓存：会话文件夹名（`folder`）、轮次水位、用户/助手条数、源索引指纹。`version: 3` 为新结构，`version: 2` 为旧平铺结构 |
| `state/<session_id>.lock` | `hooks/archive_transcript.py` | 程序 | 会话级排他锁 |
| `raw/<session_id>.jsonl` | `hooks/archive_transcript.py --mode full` | 程序 | 全量归档，含 reasoning / tool-call / tool-result；需手动调用 |
| `answers/<session_id>.jsonl` | `hooks/archive_transcript.py --mode final` | 程序 | 结论快照，只保留每轮最终回答；需手动调用 |

---

## 6. 兼容旧版平铺归档

旧结构 `conversations/*.jsonl`（一个会话一个文件、末尾 `session_sync`）继续只读兼容：

- 会话文件夹定位与扫描同时识别 `.md` 与旧 `.jsonl`；
- `version: 2` 的 state 升级到 `version: 3` 时，从旧文件扫描 `last_round` 与计数续接，新轮次写入新文件夹，旧文件不改写；
- 旧文件里的 `session_sync` 语义不变：`rounds` / `user_count` / `assistant_count` 为累计值，
  `appended_rounds` / `repaired_rounds` 为增量标记，`status=ok` 表示有内容、`no_messages` 表示快路径无新轮次。

历史排查经验见 `.project-flow/agent_lessons/26-1220-会话归档按首次时间命名.md`。

---

## 7. 约定

- 所有文件**都可以删**（甚至整个 `records/` 一起删）：删掉后下一次 `SessionStart` / `Stop` / `SessionEnd` 会重新生成；
  删 `state/*.json` 只会让归档退化为「重扫一遍自家归档」，不会重复写入对话内容。
- 新结构的目录与命名由 `archive_transcript.py` 里的常量决定（`DEFAULT_ARCHIVE_RELATIVE`、
  `CONVERSATION_DIR`、`FOLDER_STAMP_FORMAT`、`QUESTION_TITLE_MAX`、`DEFAULT_OUT_FORMAT`、
  `MD_USER_HEADING`、`MD_ASSISTANT_HEADING`、`RUNTIME_DIR`、`STATE_DIR`、`RAW_DIR`、`ANSWERS_DIR`）；
  `CONVERSATION_DIR` 仅用于定位旧版平铺归档，新会话文件夹直接写在 `records/` 根下；
  `approval_watch.py` / `approval_watch_boot.py` 只用 `runtime/`，不受会话文件夹命名影响。
