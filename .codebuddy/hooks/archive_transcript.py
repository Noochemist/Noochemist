#!/usr/bin/env python3
"""CodeBuddy hook：会话结束时由程序把聊天记录归档为 Markdown（默认）或 JSONL。

CodeBuddy 4.12.2 的 `SessionEnd` 事件会在 payload 中给出
`transcript_path`，指向本地历史索引
`<userData>/<uid>/CodeBuddyIDE/<uid>/history/<md5(workspace)>/<conversationId>/index.json`。
该索引的 `messages` 数组按时间顺序列出消息 id，正文存放在同级 `messages/<id>.json`。

脚本读取索引与消息正文，重写成规范的归档，全程不依赖大模型写文件。
完整用法见 `python3 archive_transcript.py --help` 与 `.codebuddy/docs/README.md`。

参数：
    --mode full          保留全部消息与内容块（reasoning / tool-call / tool-result 都在）
    --mode final         只输出每轮最终结论，忽略思考与工具过程
    --mode conversation  整理模式：每轮「用户直接输入 + 模型最终回答」，一个会话一个文件夹、每轮一个文件
    --format markdown    conversation 输出 Markdown（默认）；jsonl 输出 JSONL
    --scope all          遍历所有轮次；--scope last 只处理最后一轮（本轮）
    --with-prompt        final 模式下额外写入用户提问（已剥离注入标签）
    --max-chars N        单条文本字符上限，0 表示不截断

输出文件（根目录 `.codebuddy/records/`）：
    - `<YY-MMDD-hh.mm>-<会话标题>-<MD5前8位>/<YY-MMDD-hh.mm>-<问答标题>.md`
      （conversation，默认 Markdown：YAML Front Matter + 用户输入 / 模型输出正文）
    - `runtime/raw/<session_id>.jsonl`（full，程序读的全量归档）
    - `runtime/answers/<session_id>.jsonl`（final，程序读的结论快照）
（可用 `CODEBUDDY_ARCHIVE_DIR` 覆盖根目录，用 `CODEBUDDY_HISTORY_ROOT` 覆盖历史根目录，
用 `CODEBUDDY_ARCHIVE_FORMAT` 设置默认输出格式）。

conversation 模式的取舍：
    - 用户输入只保留人写的内容，剥离 `<project_rules>`、`<available_skills>`、
      `<user_info>`、`<system-reminder>` 等注入上下文；
    - 模型输出只取 text 块，丢弃 reasoning / tool-call / tool-result，因此不含思考过程；
    - 一个 session_id 一个文件夹，文件夹名尾部 MD5 前 8 位是定位键，标题只作人类可读后缀；
    - 文件夹内每轮问答一个文件，文件名时间取该轮提问时间，标题取提问前 15 字；
      时间戳固定宽度（`YY-MMDD-hh.mm`），保证同目录下按字典序就是时间顺序；
    - Markdown 文件首段 YAML Front Matter 存放 JSONL 的相关变量（session_id / session_hash /
      round / ts / title / cwd / source_path / format / mode / scope / handler / model / chars），
      正文以「## 用户输入」「## 模型输出」分隔；
    - **只写新文件**：每次只把尚未归档的新轮次写成新文件，不改写已有文件；补写回答时
      仅追加到对应轮次文件末尾。
    - 兼容旧版平铺归档：已有 `conversations/*.jsonl` 继续可读，新轮次写入新文件夹结构。

增量与开销控制：
    - 先看 `<archive>/runtime/state/<session_id>.json` 记录的 `index.json` 的 mtime 与大小，
      两者都没变就直接返回，不读任何正文文件；
    - 需要归档时只按 `messages/<id>.json` 里未被记录的轮次 id 逐个读取，
      不再全量加载数百上千条历史正文；
    - 已有归档缺少 state（升级或缓存被删）时，只扫一遍自家归档求最大轮次，仍不碰历史正文。
"""

from __future__ import annotations

import argparse
import errno
import hashlib
import json
import os
import re
import shutil
import sys
import time
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from typing import Any, Iterator

try:  # Windows 没有 fcntl，退化为无锁
    import fcntl
except ImportError:  # pragma: no cover - 非 macOS/Linux
    fcntl = None  # type: ignore[assignment]

# 归档根目录：刻意不叫 logs，避免被 .gitignore 里的 `logs/` 规则吞掉
DEFAULT_ARCHIVE_RELATIVE = Path(".codebuddy") / "records"
# 人读的对话归档只有一层目录；其余程序读写的东西都塞进 runtime/
CONVERSATION_DIR = "conversations"
RUNTIME_DIR = "runtime"
STATE_DIR = "state"
RAW_DIR = "raw"
ANSWERS_DIR = "answers"
# 等锁上限：临界区只有毫秒级，超时宁可降级也不拖住 Hook
LOCK_TIMEOUT_SEC = 5.0
LOCK_POLL_SEC = 0.05
MAX_TEXT = 4000
# 文件名里的会话定位键：session_id 的 MD5 前 8 位，足够避免同名冲突
HASH_LEN = 8
# 文件名里保留的标题长度，超出截断，避免路径过长
TITLE_MAX = 20
# 每轮问答文件的标题长度：取提问前 15 字
QUESTION_TITLE_MAX = 15
# 文件名时间前缀：两位年 + 精确到分钟，宽度固定才能按名称正确排序。
# 分秒之间用 `.`：`:` 会被 macOS 在 Finder 里显示成 `/`（看起来像路径），
# `-` 又与日期段混淆，`.` 既无歧义、也不与路径分隔符冲突。
STAMP_FORMAT = "%y-%m-%d-%H.%M"
# 会话文件夹与问答文件统一用 `YY-MMDD-hh.mm`（月日相连，与旧版平铺文件名区分）
FOLDER_STAMP_FORMAT = "%y-%m%d-%H.%M"
# 输出格式：conversation 模式默认 Markdown，环境变量可覆盖，命令行 --format 优先级最高
DEFAULT_OUT_FORMAT = os.environ.get("CODEBUDDY_ARCHIVE_FORMAT", "markdown").strip().lower()
if DEFAULT_OUT_FORMAT not in ("jsonl", "markdown"):
    DEFAULT_OUT_FORMAT = "markdown"
OUT_FORMATS = ("jsonl", "markdown")
MD_USER_HEADING = "## 用户输入"
MD_ASSISTANT_HEADING = "## 模型输出"
MD_FENCE = "---"
SAFE_NAME = re.compile(r"[^A-Za-z0-9_.-]")
# 文件名里保留中文，只替换路径分隔符与 Windows/macOS 非法字符
TITLE_UNSAFE = re.compile(r"[\\/:*?\"<>|\x00-\x1f,;，。；、]+")
# 文件名中的哈希段：8 位十六进制，两侧用 - 包裹
HASH_SEGMENT = re.compile(r"-[0-9a-f]{8}-")
RULES_HEADING_PATTERN = re.compile(r"(?i)\b(project rules|available skills|项目规则|技能)\b")

TEXT_BLOCK_TYPES = {"text", "output_text"}
NOISE_TAGS = (
    "user_info",
    "additional_data",
    "system_reminder",
    "content_policy",
    "always_applied_workspace_rules",
    "agent_requestable_workspace_rules",
    "rules",
    "communication",
    "tool_calling",
    "maximize_parallel_tool_calls",
    "maximize_context_understanding",
    "making_code_changes",
    "inline_line_numbers",
    "task_management",
    "agent_skills",
    "code-explorer_subagent_usage",
    "response_language",
    "available_skills",
    "skills",
    "skill",
    "project_rules",
    "mcp",
    "mcp_servers",
    "context",
    "workspace_context",
    "ide_context",
    "ide_opened_file",
    "environment",
    "memories",
    "memory",
    "system-reminder",
    "user-info",
    "additional-data",
)
USER_QUERY_PATTERN = re.compile(r"<user_query>(.*?)</user_query>", re.S | re.I)


def now_iso() -> str:
    """返回带时区的本地时间戳。"""
    return datetime.now().astimezone().isoformat(timespec="seconds")


def read_payload() -> dict[str, Any]:
    """读取 stdin 的 Hook JSON；解析失败时保留原始输入。"""
    if sys.stdin.isatty():
        return {}
    raw = sys.stdin.read()
    if not raw.strip():
        return {}
    try:
        payload = json.loads(raw)
    except (json.JSONDecodeError, ValueError):
        return {"hook_event_name": "Unknown", "raw": raw}
    return payload if isinstance(payload, dict) else {"hook_event_name": "Unknown", "raw": raw}


def resolve_root(payload: dict[str, Any]) -> Path:
    """推断项目根目录，用于定位归档目录。"""
    for key in ("CODEBUDDY_PROJECT_DIR", "CLAUDE_PROJECT_DIR"):
        value = os.environ.get(key)
        if value:
            return Path(value).expanduser()
    cwd = payload.get("cwd")
    if isinstance(cwd, str) and cwd.strip():
        return Path(cwd).expanduser()
    return Path(__file__).resolve().parents[2]


def history_root() -> Path | None:
    """返回 CodeBuddy 历史数据根目录，可用环境变量覆盖（便于测试）。"""
    override = os.environ.get("CODEBUDDY_HISTORY_ROOT")
    if override:
        return Path(override).expanduser()
    if sys.platform != "darwin":
        return None
    return Path.home() / "Library" / "Application Support" / "CodeBuddyExtension" / "Data"


def guess_transcript_path(cwd: str, session_id: str) -> Path | None:
    """transcript_path 缺失时，按 workspace md5 与 session_id 反查索引文件。"""
    root = history_root()
    if not root or not cwd or not session_id:
        return None
    workspace_hash = hashlib.md5(cwd.encode("utf-8")).hexdigest()
    pattern = f"*/CodeBuddyIDE/*/history/{workspace_hash}/{session_id}/index.json"
    for candidate in sorted(root.glob(pattern)):
        if candidate.is_file():
            return candidate
    return None


def resolve_source(payload: dict[str, Any]) -> Path | None:
    """确定聊天记录来源：优先 transcript_path，其次按约定反查。"""
    raw = payload.get("transcript_path")
    if isinstance(raw, str) and raw.strip():
        path = Path(raw).expanduser()
        if path.is_dir():
            index = path / "index.json"
            if index.is_file():
                return index
        if path.is_file():
            return path
    cwd = payload.get("cwd")
    session_id = payload.get("session_id")
    if isinstance(cwd, str) and isinstance(session_id, str):
        return guess_transcript_path(cwd, session_id)
    return None


def parse_jsonish(value: Any) -> Any:
    """把可能是 JSON 字符串的值解析为对象，失败则原样返回。"""
    if not isinstance(value, str):
        return value
    stripped = value.strip()
    if not stripped or stripped[0] not in "{[":
        return value
    try:
        return json.loads(stripped)
    except (json.JSONDecodeError, ValueError):
        return value


def block_text(block: Any) -> str:
    """从单个内容块中提取可读文本。"""
    if isinstance(block, str):
        return block.strip()
    if not isinstance(block, dict):
        return ""
    for key in ("text", "thinking", "content", "output", "result", "error"):
        value = block.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
        if isinstance(value, list):
            joined = "\n".join(filter(None, (block_text(item) for item in value)))
            if joined:
                return joined
        if isinstance(value, dict):
            nested = block_text(value)
            if nested:
                return nested
    name = block.get("name") or block.get("tool_name")
    kind = str(block.get("type") or "block")
    return f"[{kind}] {name}" if name else f"[{kind}]"


def to_blocks(message: Any) -> list[Any]:
    """把消息体规范化为内容块列表。"""
    parsed = parse_jsonish(message)
    if isinstance(parsed, list):
        return parsed
    if isinstance(parsed, dict):
        content = parsed.get("content")
        if isinstance(content, list):
            return content
        if isinstance(content, str):
            return [{"type": "text", "text": content}]
        if isinstance(parsed.get("text"), str):
            return [{"type": "text", "text": parsed["text"]}]
        return [parsed]
    if isinstance(parsed, str) and parsed.strip():
        return [{"type": "text", "text": parsed}]
    return []


def parse_lines(text: str) -> list[dict[str, Any]]:
    """把 JSONL 文本解析为记录列表，坏行降级为原始文本记录。"""
    records: list[dict[str, Any]] = []
    for line in text.splitlines():
        if not line.strip():
            continue
        try:
            parsed = json.loads(line)
        except (json.JSONDecodeError, ValueError):
            records.append({"role": "raw", "message": line})
            continue
        records.append(parsed if isinstance(parsed, dict) else {"role": "raw", "message": parsed})
    return records


def materialize(
    entries: list[Any],
    folder: Path | None,
    only_ids: set[str] | None = None,
) -> list[dict[str, Any]]:
    """按需加载正文：`only_ids` 给出时只读这些 id，绝不触碰其余历史正文。

    `folder` 为 None 表示来源本身已含正文（JSONL / message-list / json-array），
    此时只按 `only_ids` 过滤，不产生额外读盘。
    """
    records: list[dict[str, Any]] = []
    for entry in entries:
        if not isinstance(entry, dict):
            continue
        message_id = str(entry.get("id") or "")
        if only_ids is not None and message_id not in only_ids:
            continue
        if folder is None:
            records.append(entry)
            continue
        path = folder / f"{message_id}.json" if message_id else None
        if path is not None and path.is_file():
            try:
                loaded = json.loads(path.read_text(encoding="utf-8", errors="replace"))
            except (json.JSONDecodeError, ValueError, OSError):
                records.append({"id": message_id, "index_entry": entry, "missing": True})
                continue
            if isinstance(loaded, dict):
                # 正文通常自带 id；缺失时用索引 id 补齐，保证轮次归组稳定
                loaded.setdefault("id", message_id)
                records.append(loaded)
            continue
        records.append({"id": message_id, "index_entry": entry, "missing": True})
    return records


def load_source(
    source: Path,
) -> tuple[str, list[dict[str, Any]], list[list[str]], Path | None]:
    """识别来源格式并返回 (格式名, 条目列表, 轮次列表, 正文目录)。

    历史索引格式只返回索引条目（每条含 id），正文留待 `materialize` 按需读取，
    避免每次 Hook 都全量加载数百上千个 `messages/<id>.json`。
    """
    text = source.read_text(encoding="utf-8", errors="replace")
    if source.suffix.lower() == ".jsonl":
        return "jsonl", parse_lines(text), [], None

    try:
        data = json.loads(text)
    except (json.JSONDecodeError, ValueError):
        return "jsonl", parse_lines(text), [], None

    if isinstance(data, dict) and isinstance(data.get("messages"), list):
        rounds: list[list[str]] = []
        for request in data.get("requests") or []:
            if not isinstance(request, dict):
                continue
            ids = [item for item in request.get("messages") or [] if isinstance(item, str)]
            if ids:
                rounds.append(ids)
        entries = [item for item in data["messages"] if isinstance(item, dict)]
        folder = source.parent / "messages"
        if folder.is_dir():
            return "codebuddy-history-index", entries, rounds, folder
        return "message-list", entries, rounds, None
    if isinstance(data, list):
        return "json-array", [item if isinstance(item, dict) else {} for item in data], [], None
    if isinstance(data, dict):
        return "json-object", [data], [], None
    return "unknown", [], [], None


def group_selected(
    records: list[dict[str, Any]], pending: list[tuple[int, list[str]]]
) -> list[tuple[int, list[dict[str, Any]]]]:
    """按真实轮次号归组，仅覆盖 `pending` 指定的轮次（用于增量追加）。"""
    by_id = {str(record.get("id")): record for record in records if record.get("id")}
    grouped: list[tuple[int, list[dict[str, Any]]]] = []
    for position, ids in pending:
        group = [by_id[item] for item in ids if item in by_id]
        if group:
            grouped.append((position, group))
    return grouped


def clip(text: str, limit: int = MAX_TEXT) -> str:
    """截断文本，保留尾部提示。"""
    return text if len(text) <= limit else text[: limit - 1] + "…"


def resolve_role(record: dict[str, Any], index_entry: dict[str, Any]) -> str:
    """按记录字段顺序推断角色，兼容 CodeBuddy 与 Claude Code 两种结构。"""
    for candidate in (record.get("role"), index_entry.get("role")):
        if isinstance(candidate, str) and candidate:
            return candidate
    parsed = parse_jsonish(record.get("message"))
    if isinstance(parsed, dict):
        candidate = parsed.get("role")
        if isinstance(candidate, str) and candidate:
            return candidate
    kind = record.get("type")
    if isinstance(kind, str) and kind in {"user", "assistant", "system", "tool", "raw"}:
        return kind
    return "unknown"


def normalize_record(record: dict[str, Any], seq: int) -> dict[str, Any]:
    """把单条原始记录转换为归档行。"""
    index_entry = record.get("index_entry") if isinstance(record.get("index_entry"), dict) else {}
    blocks = to_blocks(record.get("message"))
    text = clip("\n".join(filter(None, (block_text(block) for block in blocks))))

    line: dict[str, Any] = {
        "type": "message",
        "seq": seq,
        "role": resolve_role(record, index_entry),
        "id": record.get("id") or index_entry.get("id") or "",
        "createdAt": record.get("createdAt") or "",
        "text": text,
    }
    if blocks:
        line["blocks"] = blocks
    if record.get("missing"):
        line["missing"] = True
    extra = parse_jsonish(record.get("extra"))
    if isinstance(extra, dict):
        meta = {
            key: extra[key]
            for key in ("requestId", "modelId", "modelName", "traceId", "command")
            if extra.get(key)
        }
        if meta:
            line["meta"] = meta
    return line


def strip_rules_heading(text: str) -> str:
    """剥离出现在最前面的 Markdown 规则/技能段（以 --- 分隔时才动手）。"""
    head = text.lstrip()
    if not head.startswith("#"):
        return text
    if not RULES_HEADING_PATTERN.search(head[:1200]):
        return text
    parts = re.split(r"(?m)^\s*---\s*$", head, maxsplit=1)
    if len(parts) == 2 and parts[1].strip():
        return parts[1].lstrip()
    return text


def clean_injected(text: str) -> str:
    """剥离客户端注入的上下文标签，只留下人写与人读的内容。"""
    cleaned = text
    for tag in NOISE_TAGS:
        cleaned = re.sub(rf"<{tag}>.*?</{tag}>", "", cleaned, flags=re.S | re.I)
    cleaned = strip_rules_heading(cleaned)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned.strip()


def extract_prompt(text: str) -> str:
    """从用户消息中提取真实提问，优先取 `<user_query>` 内容。"""
    match = USER_QUERY_PATTERN.search(text)
    if match:
        return clean_injected(match.group(1))
    return clean_injected(text)


def text_only(blocks: list[Any]) -> str:
    """只取正文文本块，丢弃 reasoning / tool-call / tool-result。"""
    parts: list[str] = []
    for block in blocks:
        if isinstance(block, str):
            parts.append(block.strip())
            continue
        if not isinstance(block, dict):
            continue
        if block.get("type") not in TEXT_BLOCK_TYPES:
            continue
        value = block.get("text") or block.get("content")
        if isinstance(value, str) and value.strip():
            parts.append(value.strip())
    return "\n\n".join(part for part in parts if part)


def group_rounds(
    records: list[dict[str, Any]], rounds: list[list[str]], scope: str
) -> list[tuple[int, list[dict[str, Any]]]]:
    """按轮次分组记录，返回 (轮次序号, 本轮记录)，序号保持真实值。"""
    by_id = {str(record.get("id")): record for record in records if record.get("id")}
    grouped: list[tuple[int, list[dict[str, Any]]]] = []
    for position, ids in enumerate(rounds, start=1):
        group = [by_id[item] for item in ids if item in by_id]
        if group:
            grouped.append((position, group))
    if not grouped and records:
        grouped = [(1, records)]
    if scope == "last" and grouped:
        grouped = grouped[-1:]
    return grouped


def build_final_lines(
    grouped: list[tuple[int, list[dict[str, Any]]]],
    with_prompt: bool,
    max_chars: int,
) -> list[dict[str, Any]]:
    """只输出每轮最终结论，忽略思考与工具过程。"""
    lines: list[dict[str, Any]] = []
    for round_no, group in grouped:
        prompts: list[str] = []
        answers: list[str] = []
        for record in group:
            role = resolve_role(record, {})
            blocks = to_blocks(record.get("message"))
            if role == "user":
                prompt = extract_prompt(text_only(blocks))
                if prompt:
                    prompts.append(prompt)
            elif role == "assistant":
                answer = text_only(blocks)
                if answer:
                    answers.append(answer)

        if with_prompt and prompts:
            prompt_text = "\n\n".join(prompts)
            if max_chars:
                prompt_text = prompt_text[:max_chars]
            lines.append(
                {
                    "type": "prompt",
                    "round": round_no,
                    "chars": len(prompt_text),
                    "text": prompt_text,
                }
            )

        if not answers:
            lines.append({"type": "answer", "round": round_no, "status": "no_final_answer"})
            continue

        answer_text = "\n\n".join(answers)
        if max_chars:
            answer_text = answer_text[:max_chars]
        extra = parse_jsonish(group[-1].get("extra"))
        line: dict[str, Any] = {
            "type": "answer",
            "round": round_no,
            "chars": len(answer_text),
            "text": answer_text,
        }
        if isinstance(extra, dict):
            for key in ("requestId", "modelName", "responseId"):
                if extra.get(key):
                    line[key] = extra[key]
        lines.append(line)
    return lines


def has_answer(lines: list[dict[str, Any]]) -> bool:
    """判断输出中是否含真实结论。"""
    return any(
        line.get("type") == "answer" and line.get("status") != "no_final_answer" and line.get("text")
        for line in lines
    )


def round_has_answer(group: list[dict[str, Any]]) -> bool:
    """判断某一轮里是否已经有模型的正文回答。"""
    for record in group:
        if resolve_role(record, {}) != "assistant":
            continue
        if text_only(to_blocks(record.get("message"))).strip():
            return True
    return False


def archive_dir(payload: dict[str, Any]) -> Path:
    """确定归档目录。"""
    override = os.environ.get("CODEBUDDY_ARCHIVE_DIR")
    if override:
        return Path(override).expanduser()
    return resolve_root(payload) / DEFAULT_ARCHIVE_RELATIVE


def safe_name(value: str, fallback: str) -> str:
    """把会话标识转换为安全文件名。"""
    cleaned = SAFE_NAME.sub("_", value).strip("._")
    return (cleaned or fallback)[:64]


def write_jsonl(destination: Path, lines: list[dict[str, Any]]) -> None:
    """原子写：先写临时文件再替换，避免中途崩溃留下半份归档。"""
    destination.parent.mkdir(parents=True, exist_ok=True)
    # 临时名带 pid：并发写同一目标时不会互相踩到对方的半成品
    temporary = destination.with_name(f"{destination.name}.{os.getpid()}.tmp")
    with temporary.open("w", encoding="utf-8") as handle:
        for line in lines:
            handle.write(json.dumps(line, ensure_ascii=False) + "\n")
        handle.flush()
        os.fsync(handle.fileno())
    os.replace(temporary, destination)


def message_stamp(value: Any, fmt: str = STAMP_FORMAT) -> str:
    """从 createdAt 取「本地时间、精确到分钟」的文件名前缀，如 `26-12-08-07.55`。

    createdAt 通常是 UTC 的 ISO 字符串，这里换算成本地时区再格式化；
    固定宽度保证同一目录下按文件名排序即为时间顺序。`fmt` 可切换为
    `FOLDER_STAMP_FORMAT`（`YY-MMDD-hh.mm`）用于会话文件夹与问答文件。
    """
    if isinstance(value, str):
        text = value.strip()
        if not text:
            return ""
        try:
            moments = datetime.fromisoformat(text.replace("Z", "+00:00"))
        except ValueError:
            match = re.match(r"(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})", text)
            if not match:
                return ""
            # 无法解析时区时按原样取，至少保证顺序稳定
            if fmt == STAMP_FORMAT:
                return (
                    f"{match.group(1)[2:]}-{match.group(2)}-{match.group(3)}"
                    f"-{match.group(4)}.{match.group(5)}"
                )
            return (
                f"{match.group(1)[2:]}-{match.group(2)}{match.group(3)}"
                f"-{match.group(4)}.{match.group(5)}"
            )
        return moments.astimezone().strftime(fmt)
    if isinstance(value, (int, float)):
        seconds = value / 1000 if value > 1_000_000_000_000 else value
        try:
            return datetime.fromtimestamp(seconds).strftime(fmt)
        except (OSError, OverflowError, ValueError):
            return ""
    return ""


def session_hash(session_id: str) -> str:
    """会话定位键：session_id 的 MD5 前 8 位，写进文件名用于免读定位。"""
    return hashlib.md5(session_id.encode("utf-8")).hexdigest()[:HASH_LEN]


def title_from_grouped(grouped: list[tuple[int, list[dict[str, Any]]]]) -> str:
    """从已加载的轮次里取首条用户真实输入的第一行作标题，避免重复读盘。"""
    for _, group in grouped:
        for record in group:
            if resolve_role(record, {}) != "user":
                continue
            prompt = extract_prompt(text_only(to_blocks(record.get("message"))))
            first = next((line.strip() for line in prompt.splitlines() if line.strip()), "")
            if first:
                return first[:80]
    return "session"


def conversation_slug(title: str, limit: int = TITLE_MAX) -> str:
    """把标题压成安全文件名，保留中文，最多 `TITLE_MAX` 字。"""
    cleaned = TITLE_UNSAFE.sub(" ", title)
    cleaned = re.sub(r"\s+", "-", cleaned.strip())
    cleaned = re.sub(r"-{2,}", "-", cleaned).strip("-._ ")
    return (cleaned[:limit].strip("-._ ") or "session")


def yaml_scalar(value: Any) -> str:
    """把标量序列化为 YAML 值；JSON 字符串字面量是合法 YAML 字符串。"""
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, float)):
        return str(value)
    text = str(value).replace("\r", " ").replace("\n", " ")
    return json.dumps(text, ensure_ascii=False)


def parse_yaml_scalar(text: str) -> Any:
    """解析 Front Matter 里的简单标量，够用即可，不引入 PyYAML 依赖。"""
    text = text.strip()
    if not text:
        return ""
    if text[0] in "\"'":
        try:
            return json.loads(text)
        except (json.JSONDecodeError, ValueError):
            return text.strip("\"'")
    if text.lower() in ("null", "~"):
        return None
    if text.lower() in ("true", "false"):
        return text.lower() == "true"
    if re.fullmatch(r"-?\d+", text):
        return int(text)
    return text


def parse_front_matter(text: str) -> dict[str, Any] | None:
    """解析文件开头的 YAML Front Matter（`---` 包裹），失败返回 None。"""
    lines = text.splitlines()
    if not lines or lines[0].strip() != MD_FENCE:
        return None
    for index in range(1, len(lines)):
        if lines[index].strip() != MD_FENCE:
            continue
        data: dict[str, Any] = {}
        for line in lines[1:index]:
            if ":" not in line:
                continue
            key, _, value = line.partition(":")
            if key.strip():
                data[key.strip()] = parse_yaml_scalar(value)
        return data
    return None


def build_markdown(meta: dict[str, Any], lines: list[dict[str, Any]]) -> str:
    """把 round_meta + user/assistant 行渲染为带 YAML Front Matter 的 Markdown。"""
    front = dict(meta)
    users = [line for line in lines if line.get("type") == "user"]
    answers = [line for line in lines if line.get("type") == "assistant"]
    if users:
        front["model"] = users[0].get("model", "")
        front["user_chars"] = users[0].get("chars", 0)
    if answers:
        front["assistant_model"] = answers[0].get("model", "")
        front["assistant_chars"] = answers[0].get("chars", 0)
    front["archived_at"] = now_iso()

    parts = [MD_FENCE]
    parts.extend(f"{key}: {yaml_scalar(value)}" for key, value in front.items())
    parts.append(MD_FENCE)
    for line in users:
        parts.extend(["", MD_USER_HEADING, "", str(line.get("text") or "")])
    for line in answers:
        parts.extend(["", MD_ASSISTANT_HEADING, "", str(line.get("text") or "")])
    return "\n".join(parts).rstrip() + "\n"


def write_text_atomic(destination: Path, text: str) -> None:
    """原子写文本：先写临时文件再替换，避免中途崩溃留下半份归档。"""
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_name(f"{destination.name}.{os.getpid()}.tmp")
    with temporary.open("w", encoding="utf-8") as handle:
        handle.write(text)
        handle.flush()
        os.fsync(handle.fileno())
    os.replace(temporary, destination)


def write_round(destination: Path, meta: dict[str, Any], lines: list[dict[str, Any]], out_format: str) -> None:
    """按输出格式写一整轮问答文件。"""
    if out_format == "markdown":
        write_text_atomic(destination, build_markdown(meta, lines))
    else:
        write_jsonl(destination, [meta, *lines])


def append_assistant(destination: Path, line: dict[str, Any]) -> None:
    """补写回答：按目标文件既有格式追加，不改写已有内容。"""
    if destination.suffix.lower() == ".md":
        text = f"\n\n{MD_ASSISTANT_HEADING}\n\n{line.get('text') or ''}\n"
        with destination.open("a", encoding="utf-8") as handle:
            handle.write(text)
            handle.flush()
            os.fsync(handle.fileno())
    else:
        append_jsonl(destination, [line])


def read_meta(path: Path) -> dict[str, Any] | None:
    """只读 meta：JSONL 读首行，Markdown 读 YAML Front Matter。"""
    try:
        text = path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return None
    if path.suffix.lower() == ".md":
        return parse_front_matter(text)
    first = text.splitlines()[0] if text.splitlines() else ""
    try:
        meta = json.loads(first)
    except (json.JSONDecodeError, ValueError):
        return None
    return meta if isinstance(meta, dict) else None


def glob_round_files(folder: Path | None) -> list[Path]:
    """列出会话文件夹里的问答文件，兼容 Markdown 与 JSONL 混存。"""
    if folder is None or not folder.is_dir():
        return []
    return sorted([*folder.glob("*.jsonl"), *folder.glob("*.md")])


def load_round_file(path: Path) -> tuple[dict[str, Any] | None, int, bool, bool]:
    """读取单个问答文件，返回 (meta, round, has_user, has_assistant)。"""
    try:
        text = path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return None, 0, False, False
    if path.suffix.lower() == ".md":
        meta = parse_front_matter(text)
        if meta is None:
            return None, 0, False, False
        value = meta.get("round")
        round_no = int(value) if isinstance(value, int) or (isinstance(value, str) and value.isdigit()) else 0
        return meta, round_no, MD_USER_HEADING in text, MD_ASSISTANT_HEADING in text
    rows = parse_lines(text)
    meta = next((row for row in rows if row.get("type") == "round_meta"), None)
    round_no = 0
    has_user = False
    has_assistant = False
    for row in rows:
        if row.get("type") == "user":
            has_user = True
        elif row.get("type") == "assistant":
            has_assistant = True
        value = row.get("round")
        if isinstance(value, int) and value > round_no:
            round_no = value
    return meta, round_no, has_user, has_assistant


def find_session_file(folder: Path, session_id: str) -> Path | None:
    """按文件名里的哈希段定位会话文件，命中后用首行 session_id 复核。"""
    if not folder.is_dir():
        return None
    tag = session_hash(session_id)
    for path in sorted(folder.glob(f"*-{tag}-*.jsonl")):
        meta = read_meta(path)
        if isinstance(meta, dict) and meta.get("session_id") == session_id:
            return path
    return None


def find_legacy_file(folder: Path, session_id: str) -> Path | None:
    """兼容旧命名（日期-标题）：只扫没有哈希段的文件，且仅读首行。"""
    if not folder.is_dir():
        return None
    for path in sorted(folder.glob("*.jsonl")):
        if HASH_SEGMENT.search(path.name):
            continue
        meta = read_meta(path)
        if isinstance(meta, dict) and meta.get("session_id") == session_id:
            return path
    return None


def scan_archive_detail(path: Path) -> dict[str, Any]:
    """扫描自家归档，返回轮次与「有提问 / 有回答」的轮次集合。

    `asked` 与 `answered` 用来发现「只写了提问、回答始终没补上」的轮次：
    早期版本在模型回复尚未写入历史时就推进了水位，这些轮次需要事后补写回答。
    """
    detail: dict[str, Any] = {
        "highest": 0,
        "users": 0,
        "assistants": 0,
        "asked": set(),
        "answered": set(),
    }
    if not path.is_file():
        return detail
    try:
        with path.open("r", encoding="utf-8", errors="replace") as handle:
            for line in handle:
                if not line.strip():
                    continue
                try:
                    row = json.loads(line)
                except (json.JSONDecodeError, ValueError):
                    continue
                if not isinstance(row, dict):
                    continue
                value = row.get("round")
                if isinstance(value, int) and value > detail["highest"]:
                    detail["highest"] = value
                kind = row.get("type")
                if kind == "user":
                    detail["users"] += 1
                    if isinstance(value, int):
                        detail["asked"].add(value)
                elif kind == "assistant":
                    detail["assistants"] += 1
                    if isinstance(value, int):
                        detail["answered"].add(value)
    except OSError:
        return detail
    return detail


def scan_archive(path: Path) -> tuple[int, int, int]:
    """扫描自家归档，返回 (最大轮次, 用户条数, 助手条数)；只读本文件。"""
    detail = scan_archive_detail(path)
    return detail["highest"], detail["users"], detail["assistants"]


def find_session_folder(folder: Path, session_id: str) -> Path | None:
    """按目录名里的哈希段定位会话文件夹，命中后读任一问答文件首行复核 session_id。"""
    if not folder.is_dir() or not session_id:
        return None
    tag = session_hash(session_id)
    for candidate in sorted(folder.iterdir()):
        if not candidate.is_dir() or not candidate.name.endswith(f"-{tag}"):
            continue
        for path in glob_round_files(candidate):
            meta = read_meta(path)
            if isinstance(meta, dict) and meta.get("session_id") == session_id:
                return candidate
    return None


def scan_session_folder(folder: Path | None) -> dict[str, Any]:
    """扫描会话文件夹，返回轮次统计与「轮次 -> 文件」映射。

    每轮问答文件的 `type` 为 `round_meta`（含 round / ts / title）、`user`、`assistant`。
    `asked` / `answered` 用来补写「有提问、缺回答」的历史轮次。
    `round_files` 让补写时直接定位到对应轮次文件，不必再全目录搜索。
    """
    detail: dict[str, Any] = {
        "highest": 0,
        "users": 0,
        "assistants": 0,
        "asked": set(),
        "answered": set(),
        "round_files": {},
    }
    for path in glob_round_files(folder):
        _, round_no, has_user, has_assistant = load_round_file(path)
        if not round_no:
            continue
        detail["round_files"][round_no] = path
        if round_no > detail["highest"]:
            detail["highest"] = round_no
        if has_user:
            detail["users"] += 1
            detail["asked"].add(round_no)
        if has_assistant:
            detail["assistants"] += 1
            detail["answered"].add(round_no)
    return detail


def append_jsonl(destination: Path, lines: list[dict[str, Any]]) -> None:
    """追加写入若干 JSON 行；文件不存在时创建，绝不改写已有内容。"""
    destination.parent.mkdir(parents=True, exist_ok=True)
    with destination.open("a", encoding="utf-8") as handle:
        for line in lines:
            handle.write(json.dumps(line, ensure_ascii=False) + "\n")
        handle.flush()
        os.fsync(handle.fileno())


def state_path(archive: Path, session_id: str) -> Path:
    """每个会话一份增量状态，记录已归档轮次与源索引指纹。"""
    return archive / RUNTIME_DIR / STATE_DIR / f"{safe_name(session_id, 'session')}.json"


def load_state(path: Path) -> dict[str, Any]:
    """读取增量状态；缺失或损坏时返回空字典，退化为一次扫描。"""
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def save_state(path: Path, data: dict[str, Any]) -> None:
    """原子写状态，避免并发或崩溃留下半份缓存。"""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(f"{path.name}.{os.getpid()}.tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    os.replace(temporary, path)


def lock_path(archive: Path, session_id: str) -> Path:
    """每个会话一把排他锁，和状态文件放在同一目录。"""
    return archive / RUNTIME_DIR / STATE_DIR / f"{safe_name(session_id, 'session')}.lock"


@contextmanager
def session_lock(path: Path, timeout: float = LOCK_TIMEOUT_SEC) -> Iterator[None]:
    """对同一会话的归档写入加排他锁，串行化 Stop 与 SessionEnd 的并发追加。

    `Stop` 与 `SessionEnd` 可能几乎同时触发，两边都会读状态再决定追加，
    没有锁就会各写一份。这里用 `flock` 把「读状态 → 追加 → 写状态」整体串起来。

    等锁超过 `timeout` 时降级为无锁执行：Hook 不能为了归档把会话卡住，
    最坏结果只是多一行 `session_sync`，不会丢内容。
    """
    if fcntl is None:  # pragma: no cover - 非 macOS/Linux
        yield
        return

    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a+") as handle:
        deadline = time.monotonic() + timeout
        locked = False
        while True:
            try:
                fcntl.flock(handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
                locked = True
                break
            except OSError as exc:
                if exc.errno not in (errno.EACCES, errno.EAGAIN):
                    raise
                if time.monotonic() >= deadline:
                    print(f"archive lock timeout: {path.name}", file=sys.stderr)
                    break
                time.sleep(LOCK_POLL_SEC)
        try:
            yield
        finally:
            if locked:
                fcntl.flock(handle.fileno(), fcntl.LOCK_UN)


def build_conversation_lines(
    grouped: list[tuple[int, list[dict[str, Any]]]], max_chars: int
) -> list[dict[str, Any]]:
    """每轮输出用户输入与模型最终回答，丢弃思考与工具过程。"""
    lines: list[dict[str, Any]] = []
    for round_no, group in grouped:
        prompts: list[str] = []
        answers: list[str] = []
        prompt_ts = ""
        answer_ts = ""
        model = ""
        for record in group:
            role = resolve_role(record, {})
            blocks = to_blocks(record.get("message"))
            extra = parse_jsonish(record.get("extra"))
            if isinstance(extra, dict) and not model:
                model = str(extra.get("modelName") or extra.get("modelId") or "")
            created = str(record.get("createdAt") or "")
            if role == "user":
                prompt = extract_prompt(text_only(blocks))
                if prompt:
                    prompts.append(prompt)
                    prompt_ts = prompt_ts or created
            elif role == "assistant":
                answer = text_only(blocks)
                if answer:
                    answers.append(answer)
                    answer_ts = answer_ts or created
        if prompts:
            text = "\n\n".join(prompts)
            if max_chars:
                text = text[:max_chars]
            lines.append(
                {
                    "type": "user",
                    "round": round_no,
                    "ts": prompt_ts or now_iso(),
                    "model": model or "unknown",
                    "chars": len(text),
                    "text": text,
                }
            )
        if answers:
            text = "\n\n".join(answers)
            if max_chars:
                text = text[:max_chars]
            lines.append(
                {
                    "type": "assistant",
                    "round": round_no,
                    "ts": answer_ts or now_iso(),
                    "model": model or "unknown",
                    "chars": len(text),
                    "text": text,
                }
            )
    return lines


def last_model(grouped: list[tuple[int, list[dict[str, Any]]]]) -> str:
    """取会话里最后一个可用的模型名。"""
    model = ""
    for _, group in grouped:
        for record in group:
            if resolve_role(record, {}) != "assistant":
                continue
            extra = parse_jsonish(record.get("extra"))
            if isinstance(extra, dict):
                candidate = extra.get("modelName") or extra.get("modelId")
                if candidate:
                    model = str(candidate)
    return model or "unknown"


def build_conversation(
    payload: dict[str, Any],
    scope: str = "all",
    max_chars: int = 0,
    out_format: str = DEFAULT_OUT_FORMAT,
    rebuild: bool = False,
) -> Path | None:
    """整理模式入口：取同会话排他锁后增量追加，串行化 Stop 与 SessionEnd。

    `Stop` 与 `SessionEnd` 可能同时到达，两边都会「读状态再追加」。
    不加锁时两边都可能判定为「有新轮次」，各写一份正文。

    两类「补写」行为：
        1. 最后一轮若还没有回答，本批先不写它（水位也不推进），等回答到了再一起写；
        2. 历史里只写了提问、回答缺失的轮次，每次都会尝试补一行 `assistant`。
    返回值为 None 表示这一批没有任何可写内容（例如首轮回复还没到），此时不建文件。
    """
    session_id = str(payload.get("session_id") or "")
    source = resolve_source(payload)
    archive = archive_dir(payload)
    key = session_id or (source.parent.name if source else "unknown")

    with session_lock(lock_path(archive, key)):
        return append_conversation(
            payload,
            session_id=session_id,
            source=source,
            archive=archive,
            key=key,
            scope=scope,
            max_chars=max_chars,
            out_format=out_format,
            rebuild=rebuild,
        )


def append_conversation(
    payload: dict[str, Any],
    *,
    session_id: str,
    source: Path | None,
    archive: Path,
    key: str,
    scope: str,
    max_chars: int,
    out_format: str = DEFAULT_OUT_FORMAT,
    rebuild: bool = False,
) -> Path | None:
    """在已持有会话锁的前提下执行增量追加（一个会话一个文件夹，每轮问答一个文件）。

    会话文件夹 `<YY-MMDD-hh.mm>-<会话标题>-<MD5前8位>`，文件夹内每个问答文件
    `<YY-MMDD-hh.mm>-<提问前15字>.<md|jsonl>`。默认 Markdown（YAML Front Matter + 正文），
    可用 `--format jsonl` 或环境变量切换。每次只写尚未归档的新轮次，不改写已有文件；
    源索引指纹未变时直接返回，零读取。兼容旧版平铺 `conversations/*.jsonl`。
    """
    cwd = str(payload.get("cwd") or "")
    tag = session_hash(key)
    flat_folder = archive / CONVERSATION_DIR
    extension = ".md" if out_format == "markdown" else ".jsonl"

    if source is None:
        if not session_id and not cwd:
            # 手工执行且 stdin 没有任何 Hook payload：不写 missing 垃圾，给出明确提示。
            print(
                "archive skipped: no Hook payload on stdin. "
                "Pass session_id/cwd/transcript_path via stdin, or use --rebuild-all.",
                file=sys.stderr,
            )
            return None
        stamp = datetime.now().strftime(FOLDER_STAMP_FORMAT)
        folder = archive / f"{stamp}-missing-{tag}"
        folder.mkdir(parents=True, exist_ok=True)
        destination = folder / f"{stamp}-missing{extension}"
        if not destination.is_file():
            meta = {
                "type": "round_meta",
                "session_id": session_id or key,
                "session_hash": tag,
                "round": 0,
                "ts": now_iso(),
                "title": "missing transcript",
                "status": "missing_transcript",
                "cwd": cwd,
                "mode": "conversation",
                "scope": scope,
                "handler": "archive_transcript.py",
            }
            write_round(destination, meta, [], out_format)
        return folder

    stat = source.stat()
    state_file = state_path(archive, key)
    state = load_state(state_file)

    if rebuild:
        # 全量重建：丢弃本会话的旧文件夹与 state 水位，从历史第一轮重新归档。
        # 只删带本会话哈希段的文件夹与 state，不碰旧版平铺 conversations/。
        tag = session_hash(key)
        for candidate in archive.iterdir():
            if candidate.is_dir() and candidate.name.endswith(f"-{tag}"):
                shutil.rmtree(candidate)
        for stale in (state_file, lock_path(archive, key)):
            if stale.exists():
                stale.unlink()
        state = {}
    version = int(state.get("version") or 0)

    # 快路径：源索引的 mtime 与大小都没变，说明没有新内容，直接返回。
    cached_name = state.get("folder") if isinstance(state.get("folder"), str) else ""
    cached_folder = archive / cached_name if cached_name else None
    if (
        version >= 3
        and cached_folder is not None
        and cached_folder.is_dir()
        and state.get("index_mtime_ns") == stat.st_mtime_ns
        and state.get("index_size") == stat.st_size
    ):
        return cached_folder

    folder = (
        cached_folder
        if cached_folder is not None and cached_folder.is_dir()
        else find_session_folder(archive, session_id or key)
    )

    # 基线统计：新版扫描会话文件夹；旧版从平铺文件续接轮次号，避免重复归档。
    legacy_name = state.get("file") if isinstance(state.get("file"), str) else ""
    legacy_file = (
        flat_folder / legacy_name
        if legacy_name
        else find_session_file(flat_folder, key) or find_legacy_file(flat_folder, key)
    )
    if rebuild:
        # 重建必须从历史第一轮开始；旧平铺归档只作兼容读取，不能当基线抬高水位。
        legacy_file = None
    if version >= 3 and folder is not None:
        detail = scan_session_folder(folder)
        start = int(state.get("last_round") or 0)
        base_users = int(state.get("user_count") or 0)
        base_assistants = int(state.get("assistant_count") or 0)
    else:
        detail = scan_archive_detail(legacy_file) if legacy_file is not None and legacy_file.is_file() else scan_session_folder(folder)
        start = int(detail["highest"])
        base_users = int(detail["users"])
        base_assistants = int(detail["assistants"])
    asked: set[int] = set(detail["asked"])
    answered: set[int] = set(detail["answered"])
    round_files: dict[int, Path] = dict(detail.get("round_files") or {})

    created = folder is None
    format_name, entries, rounds, messages_dir = load_source(source)

    grouped: list[tuple[int, list[dict[str, Any]]]]
    if rounds:
        pending = [(position, ids) for position, ids in enumerate(rounds, start=1) if position > start]
        if scope == "last" and pending:
            pending = pending[-1:]
        needed = {message_id for _, ids in pending for message_id in ids}
        # 只加载待追加轮次涉及的正文，其余历史一律不读
        grouped = group_selected(materialize(entries, messages_dir, needed) if needed else [], pending)
        # 最后一轮经常还没拿到回复（Stop 触发时模型消息尚未写进历史索引）：
        # 一旦把水位推过去，这一轮的回答就永远补不进来，所以先扣住，等回答到了再一起写。
        if grouped and grouped[-1][0] == len(rounds) and not round_has_answer(grouped[-1][1]):
            grouped = grouped[:-1]
    else:
        # 无轮次信息（JSONL / message-list）：整体视为一轮，已归档则不再重复
        grouped = [(1, materialize(entries, messages_dir, None))] if not start else []

    # 补写历史遗留：仅在新结构内自愈；旧平铺归档不改写（其文件是整体追加式）。
    repaired: list[tuple[int, dict[str, Any]]] = []
    if version >= 3 and folder is not None and rounds and asked:
        gaps = [position for position in sorted(asked) if position not in answered and position <= len(rounds)]
        ids = [message_id for position in gaps for message_id in rounds[position - 1]]
        if ids:
            rebuilt = group_selected(
                materialize(entries, messages_dir, set(ids)),
                [(position, rounds[position - 1]) for position in gaps],
            )
            for position, group in rebuilt:
                for line in build_conversation_lines([(position, group)], max_chars):
                    if line["type"] == "assistant":
                        repaired.append((position, line))

    if created and not grouped:
        # 首轮回复还没到：不建空文件夹，也不写水位，等下一次带着回复一起来建。
        return None

    title = title_from_grouped(grouped) if created else str(state.get("title") or "")
    if not title:
        title = "session"

    if created:
        session_stamp = ""
        for record in grouped[0][1]:
            session_stamp = message_stamp(record.get("createdAt"), FOLDER_STAMP_FORMAT)
            if session_stamp:
                break
        session_stamp = session_stamp or datetime.now().strftime(FOLDER_STAMP_FORMAT)
        slug = conversation_slug(title, TITLE_MAX)
        folder = archive / f"{session_stamp}-{slug}-{tag}"
        counter = 2
        while folder.exists():
            folder = archive / f"{session_stamp}-{slug}-{tag}-{counter}"
            counter += 1
        folder.mkdir(parents=True, exist_ok=True)

    new_users = 0
    new_assistants = 0
    for round_no, group in grouped:
        lines = build_conversation_lines([(round_no, group)], max_chars)
        if not lines:
            continue
        prompt_ts = ""
        question = ""
        for record in group:
            if resolve_role(record, {}) == "user":
                prompt_ts = str(record.get("createdAt") or "")
                question = extract_prompt(text_only(to_blocks(record.get("message"))))
                break
        first_line = next((line.strip() for line in question.splitlines() if line.strip()), "提问")
        q_stamp = message_stamp(prompt_ts, FOLDER_STAMP_FORMAT) or datetime.now().strftime(FOLDER_STAMP_FORMAT)
        q_slug = conversation_slug(first_line, QUESTION_TITLE_MAX)
        destination = folder / f"{q_stamp}-{q_slug}{extension}"
        counter = 2
        while destination.exists():
            destination = folder / f"{q_stamp}-{q_slug}-{counter}{extension}"
            counter += 1
        meta: dict[str, Any] = {
            "type": "round_meta",
            "session_id": session_id or key,
            "session_hash": tag,
            "round": round_no,
            "ts": prompt_ts or now_iso(),
            "title": first_line[:80],
            "cwd": cwd,
            "source_path": str(source),
            "format": format_name,
            "mode": "conversation",
            "scope": scope,
            "handler": "archive_transcript.py",
        }
        write_round(destination, meta, lines, out_format)
        round_files[round_no] = destination
        new_users += sum(1 for line in lines if line["type"] == "user")
        new_assistants += sum(1 for line in lines if line["type"] == "assistant")

    # 补写历史遗留：只追加到对应轮次文件末尾，不改写已有内容；按目标文件既有格式追加。
    for position, line in repaired:
        path = round_files.get(position)
        if path is not None and path.is_file():
            append_assistant(path, line)
            new_assistants += 1

    highest = max([position for position, _ in grouped] + [start])
    save_state(
        state_file,
        {
            "version": 3,
            "session_id": session_id or key,
            "folder": folder.name,
            "title": title,
            "last_round": highest,
            "user_count": base_users + new_users,
            "assistant_count": base_assistants + new_assistants,
            "index_mtime_ns": stat.st_mtime_ns,
            "index_size": stat.st_size,
            "updated_at": now_iso(),
        },
    )
    return folder


def build_archive(
    payload: dict[str, Any],
    mode: str = "full",
    scope: str = "all",
    with_prompt: bool = False,
    max_chars: int = 0,
    out_format: str = DEFAULT_OUT_FORMAT,
    rebuild: bool = False,
) -> Path | None:
    """生成归档文件并返回其路径。

    `mode="final"` 只写每轮最终结论（纯文本），丢弃 reasoning / tool-call / tool-result，
    归档到 `<archive>/runtime/answers/<session_id>.jsonl`；
    `mode="conversation"` 增量追加每轮用户输入与最终回答，归档到
    `<archive>/<YY-MMDD-hh.mm>-<会话标题>-<MD5前8位>/<YY-MMDD-hh.mm>-<问答标题>.<md|jsonl>`；
    `mode="full"` 保留全部消息与内容块，归档到 `<archive>/runtime/raw/<session_id>.jsonl`。

    `full` / `final` 是程序读的全量/结论快照，始终为 JSONL；`out_format` 仅作用于 `conversation`。
    """
    if mode == "conversation":
        return build_conversation(payload, scope, max_chars, out_format, rebuild)

    session_id = str(payload.get("session_id") or "")
    cwd = str(payload.get("cwd") or "")
    source = resolve_source(payload)
    tag = safe_name(session_id or (source.parent.name if source else ""), "session")
    base = archive_dir(payload)
    destination = (
        base / RUNTIME_DIR / ANSWERS_DIR / f"{tag}.jsonl"
        if mode == "final"
        else base / RUNTIME_DIR / RAW_DIR / f"{tag}.jsonl"
    )

    if source is None:
        write_jsonl(
            destination,
            [
                {
                    "type": "archive_meta",
                    "archived_at": now_iso(),
                    "session_id": session_id,
                    "cwd": cwd,
                    "status": "missing_transcript",
                    "mode": mode,
                    "scope": scope,
                    "message_count": 0,
                    "handler": "archive_transcript.py",
                }
            ],
        )
        return destination

    format_name, entries, rounds, messages_dir = load_source(source)

    if mode == "final":
        # 只看最后一轮时只加载该轮正文，避免全量读取数百上千条历史消息。
        if scope == "last" and rounds:
            records = materialize(entries, messages_dir, set(rounds[-1]))
            grouped = group_selected(records, [(len(rounds), rounds[-1])])
        else:
            records = materialize(entries, messages_dir, None)
            grouped = group_rounds(records, rounds, scope)
        body = build_final_lines(grouped, with_prompt, max_chars)
        answered = has_answer(body)
        fallback_round: int | None = None
        pending_round: int | None = None

        # 本轮结论尚未落盘（例如 Stop 早于历史写入）时，回退到最近一个已完成轮次，
        # 并显式标记 fallback，避免把上一轮结论当成本轮结论。
        if not answered and scope == "last":
            # 回退路径才需要历史轮次正文，属于低频分支。
            records = materialize(entries, messages_dir, None)
            candidates = group_rounds(records, rounds, "all")
            if len(candidates) > 1:
                pending_round = candidates[-1][0]
                for round_no, group in reversed(candidates[:-1]):
                    trial = build_final_lines([(round_no, group)], with_prompt, max_chars)
                    if has_answer(trial):
                        for line in trial:
                            if line.get("type") == "answer":
                                line["fallback"] = True
                        body = trial
                        answered = True
                        fallback_round = round_no
                        break

        status = "no_final_answer"
        if answered:
            status = "fallback_latest" if fallback_round is not None else "ok"
        meta = {
            "type": "archive_meta",
            "archived_at": now_iso(),
            "session_id": session_id or source.parent.name,
            "cwd": cwd,
            "status": status,
            "mode": "final",
            "scope": scope,
            "format": format_name,
            "source_path": str(source),
            "reason": payload.get("reason", ""),
            "rounds": len(grouped),
            "answer_count": sum(1 for line in body if line.get("type") == "answer" and line.get("text")),
            "handler": "archive_transcript.py",
        }
        if pending_round is not None:
            meta["pending_round"] = pending_round
        if fallback_round is not None:
            meta["fallback_round"] = fallback_round
        write_jsonl(destination, [meta, *body])
        return destination

    lines: list[dict[str, Any]] = []
    for seq, record in enumerate(materialize(entries, messages_dir, None), start=1):
        line = normalize_record(record, seq)
        if max_chars > 0:
            line["text"] = clip(line["text"], max_chars)
        lines.append(line)

    meta = {
        "type": "archive_meta",
        "archived_at": now_iso(),
        "session_id": session_id or source.parent.name,
        "cwd": cwd,
        "status": "ok" if lines else "no_messages",
        "mode": "full",
        "scope": scope,
        "format": format_name,
        "source_path": str(source),
        "reason": payload.get("reason", ""),
        "message_count": len(lines),
        "handler": "archive_transcript.py",
    }
    write_jsonl(destination, [meta, *lines])
    return destination


def rebuild_all(root: Path, out_format: str, scope: str, max_chars: int) -> int:
    """从客户端历史重建当前 workspace 的全部会话，返回成功数。

    只处理当前 workspace（`md5(root)`）下的历史索引；每个会话独立取锁并强制重建，
    因此旧的会话文件夹与 state 水位会被丢弃，按新输出格式全量重写。
    """
    source_root = history_root()
    if source_root is None:
        print("rebuild: history root not found; set CODEBUDDY_HISTORY_ROOT", file=sys.stderr)
        return 0
    workspace_hash = hashlib.md5(str(root).encode("utf-8")).hexdigest()
    pattern = f"*/CodeBuddyIDE/*/history/{workspace_hash}/*/index.json"
    indexes = sorted(path for path in source_root.glob(pattern) if path.is_file())
    if not indexes:
        print(f"rebuild: no sessions found for workspace {workspace_hash} ({root})", file=sys.stderr)
        return 0

    ok = 0
    for index in indexes:
        session_id = index.parent.name
        payload = {
            "session_id": session_id,
            "cwd": str(root),
            "hook_event_name": "SessionEnd",
            "transcript_path": str(index),
        }
        try:
            result = build_archive(
                payload,
                mode="conversation",
                scope=scope,
                max_chars=max_chars,
                out_format=out_format,
                rebuild=True,
            )
            count = len(glob_round_files(result)) if result is not None else 0
            print(f"rebuild ok: {session_id[:12]} -> {count} files")
            ok += 1
        except Exception as exc:  # 单个会话失败不影响其他会话
            print(f"rebuild skip: {session_id[:12]} ({exc})", file=sys.stderr)
    print(f"rebuild done: {ok}/{len(indexes)} sessions")
    return ok


def parse_args(argv: list[str]) -> argparse.Namespace:
    """解析命令行参数；未知参数忽略，避免 Hook 运行器附加参数导致失败。"""
    parser = argparse.ArgumentParser(
        prog="archive_transcript.py",
        description=(
            "把 CodeBuddy 会话聊天记录归档为 Markdown（默认）或 JSONL。\n"
            "数据源为 Hook payload 的 transcript_path；缺失时按 cwd + session_id 反查客户端历史索引。"
        ),
        epilog="""示例：
  # 会话结束时由 Hook 调用（默认 Markdown）
  python3 archive_transcript.py --mode conversation
  # 只归档最后一轮，输出 JSONL
  python3 archive_transcript.py --mode conversation --scope last --format jsonl
  # 每轮回答截断到 2000 字
  python3 archive_transcript.py --mode conversation --max-chars 2000
  # 从 stdin 读 Hook payload
  printf '{"session_id":"s1","cwd":"/p","transcript_path":"/p/index.json"}' \\
    | python3 archive_transcript.py --mode conversation
  # 把当前项目所有历史会话按新格式全量重建（手工整理历史用）
  python3 archive_transcript.py --rebuild-all
  # 同上但输出 JSONL
  python3 archive_transcript.py --rebuild-all --format jsonl

环境变量：
  CODEBUDDY_PROJECT_DIR     归档根目录定位（默认用 payload.cwd）
  CODEBUDDY_ARCHIVE_DIR     覆盖归档根目录（默认 <project>/.codebuddy/records）
  CODEBUDDY_HISTORY_ROOT    覆盖客户端历史根目录（默认 macOS 应用支持目录）
  CODEBUDDY_ARCHIVE_FORMAT  默认输出格式 jsonl|markdown（默认 markdown，--format 优先）

输出位置：
  conversation  -> <archive>/<YY-MMDD-hh.mm>-<会话标题>-<哈希前8位>/<YY-MMDD-hh.mm>-<问答标题>.md
  full          -> <archive>/runtime/raw/<session_id>.jsonl
  final         -> <archive>/runtime/answers/<session_id>.jsonl

说明：
  --format 仅作用于 conversation 模式；full / final 是程序读的快照，始终为 JSONL。
  conversation 为增量归档：源索引指纹未变则零读取；最后一轮无回答时扣住不写，
  回答落盘后补写到对应文件。退出码恒为 0，失败只写 stderr，绝不阻塞会话。
  --rebuild-all 不走 stdin：扫描当前 workspace 的全部历史会话，丢弃旧文件夹与
  state 水位后按新格式全量重建，可直接手工执行。""",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument(
        "--mode",
        choices=("full", "final", "conversation"),
        default="full",
        help=(
            "归档模式：full=保留全部消息与内容块（手动调用默认）；"
            "final=只写每轮最终结论；conversation=一个会话一个文件夹、每轮问答一个文件"
        ),
    )
    parser.add_argument(
        "--format",
        dest="format",
        choices=OUT_FORMATS,
        default=DEFAULT_OUT_FORMAT,
        help=(
            "conversation 模式的输出格式：markdown=YAML Front Matter + 正文（默认）；"
            "jsonl=每行一个 JSON 对象。环境变量 CODEBUDDY_ARCHIVE_FORMAT 可设默认值"
        ),
    )
    parser.add_argument(
        "--rebuild-all",
        action="store_true",
        help=(
            "批量重建：扫描当前 workspace 的全部历史会话，丢弃旧文件夹与 state 水位，"
            "按当前 --format 全量重写；不读 stdin，供手工整理历史使用"
        ),
    )
    parser.add_argument(
        "--scope",
        choices=("all", "last"),
        default="all",
        help="all=所有轮次（默认）；last=仅最后一轮（本轮）",
    )
    parser.add_argument(
        "--with-prompt",
        action="store_true",
        help="final 模式下额外写入每轮用户提问（已剥离注入标签）",
    )
    parser.add_argument(
        "--max-chars",
        type=int,
        default=0,
        help="单条文本字符上限，0 表示不截断（final 模式默认不截断）",
    )
    return parser.parse_known_args(argv)[0]


def main() -> int:
    args = parse_args(sys.argv[1:])
    if args.rebuild_all:
        # 批量重建不需要 stdin；项目根由环境变量或脚本位置推断。
        root = resolve_root({})
        try:
            rebuild_all(root, args.format, args.scope, max(0, args.max_chars))
        except Exception as exc:
            print(f"rebuild skipped: {exc}", file=sys.stderr)
        return 0

    payload = read_payload()
    try:
        build_archive(
            payload,
            mode=args.mode,
            scope=args.scope,
            with_prompt=args.with_prompt,
            max_chars=max(0, args.max_chars),
            out_format=args.format,
        )
    except Exception as exc:  # 归档失败不得阻塞会话
        print(f"archive skipped: {exc}", file=sys.stderr)
    print(json.dumps({"continue": True, "suppressOutput": True}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
