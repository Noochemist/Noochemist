#!/usr/bin/env python3
"""旁路监听 CodeBuddy 扩展日志，在「等待用户确认」时先响铃，而不是点击之后。

为什么不用 Hook：
    实测扩展日志的顺序是
        [TerminalExecutor] 状态变更: pending -> stream_executing, event: user_confirmed
        [ToolHookExecutor] PreToolUse hook result: allowed=true …
    即 PreToolUse 在用户点击之后才执行，用它提醒已经太晚；
    而 `Notification` 的 permission_prompt 在当前版本未接线。

监听什么：
    主信号是客户端弹出确认框时写下的日志（比用户点击早数秒）：
        [ToolManager] 请求用户确认: call_xxx - execute_command - execute
    兜底信号是状态机停留：
        [TerminalExecutor] 状态变更: parsing -> pending, event: key_parameters_parsed, instance: call_xxx
        [TerminalExecutor] 状态变更: pending -> stream_executing, event: user_confirmed, instance: call_xxx
    自动执行时 pending 同一毫秒闭合；若超过 grace 秒仍未闭合，同样判定为等待确认（兼容文案变更）。

    实测（2026-12-08 日志，69 次工具调用）：「请求用户确认」只出现在真实弹窗的 24 次调用上，
    自动放行的 45 次调用没有该行。因此两类信号用不同音效区分：
        请求用户确认（真弹窗）     -> --sound-requested，默认 Glass.aiff（清脆）
        pending 停留（兜底/不确定） -> --sound-fallback，默认 Basso.aiff（低沉）

在哪找日志（2026-12-09 修正）：
    客户端新版把日志写在 `Logs/CodeBuddyIDE/<日期>/<workspace>.log`，
    旧版 VSCode 结构才是 `Logs/<时间戳>/window<N>/exthost/<扩展>/*.log`。
    只匹配旧结构会导致「弹窗从不响铃」，所以两种都收，并同时跟踪近期活跃的多个文件
    （多窗口 / 多 workspace 各写各的文件）。

为什么还要看日志行自带的时间（`--max-age`，默认 5 秒）：
    客户端是缓冲写盘：一段密集的工具调用可能攒了几十秒才落盘。
    实测 2026-12-09 08:50:45 写下的「请求用户确认」，直到 08:51:08 才出现在文件里，
    此时确认框早已被自动确认，补响一声就是纯噪音。
    所以「请求用户确认」超过 max-age 才被读到就只记录 `reason=..._stale`、不响铃；
    pending 兜底不看年龄——它代表此刻仍然挂着，响铃仍然有意义。

工具实例 id 有两种形态，必须都能匹配：
    `call_00_xxxxxxxx`（旧）与 `chatcmpl-tool-xxxxxxxx`（当前），
    统一按「字母数字、下划线、短横线」组成的 token 处理（不包含点号，避免命中文档里的省略写法）。

用法：
    python3 .codebuddy/hooks/approval_watch.py --follow           # 常驻
    python3 .codebuddy/hooks/approval_watch.py --once --log F     # 处理既有内容后退出
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
from datetime import datetime
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Any

DEFAULT_SOUND_REQUESTED = "/System/Library/Sounds/Glass.aiff"
DEFAULT_SOUND_FALLBACK = "/System/Library/Sounds/Basso.aiff"
DEFAULT_SOUND_PLAYER = "afplay"
DEFAULT_LOG_RELATIVE = Path(".codebuddy") / "records" / "runtime" / "approvals.jsonl"

# reason -> 音效档位（requested=确认框，fallback=兜底判定）
SOUND_SLOT_BY_REASON = {
    "user_confirm_requested": "requested",
    "pending_timeout": "fallback",
    "pending_at_eof": "fallback",
}

# 日志行前缀：兼容两种客户端格式
#   [2026/12/8 08:54:54.347] [Info] [ToolManager]  ...
#   2026-12-08 17:42:35.000 [info] [TerminalExecutor] ...
# 锚定行首时间戳可以避开「正文里引用了同样的句子」这类误报
LOG_LINE_PREFIX = (
    r"^\s*\[?\d{4}[-/]\d{1,2}[-/]\d{1,2}[ T]\d{1,2}:\d{2}:\d{2}(?:\.\d{1,6})?\]?"
    r"\s*(?:\[(?:info|Info|warn|Warn|error|Error)\]\s*)?"
)
# 工具实例 id：call_00_xxx 与 chatcmpl-tool-xxx 都要匹配；不含 `.`，避免命中文档里的 `call_xxx...`
INSTANCE_PATTERN = r"[\w\-]+"

# 日志行自带的写入时间。客户端是缓冲写盘，忙起来可能几秒甚至几十秒才刷一次，
# 所以「读到的时刻」不等于「事件发生的时刻」，用它判断提醒是否已经过期。
LINE_TS_RE = re.compile(
    r"^[\s\[]*(\d{4})[-/](\d{1,2})[-/](\d{1,2})[ T](\d{1,2}):(\d{2}):(\d{2})(?:[.,](\d{1,6}))?"
)

# 必须同时命中 [ToolManager] 与「- 工具名 - execute」结构，避免日志里被引用的同名字符串误报
REQUEST_RE = re.compile(
    rf"{LOG_LINE_PREFIX}\[ToolManager\]\s*请求用户确认:\s*"
    rf"({INSTANCE_PATTERN})\s*-\s*([\w:.]+)\s*-\s*execute"
)
PENDING_RE = re.compile(
    rf"{LOG_LINE_PREFIX}\[[\w:.]+\]\s*状态变更:\s*parsing\s*->\s*pending"
    rf".*?instance:\s*({INSTANCE_PATTERN})"
)
TOOL_PREFIX_RE = re.compile(r"\[Tool:([\w:.]+)\]")
LEAVE_RE = re.compile(
    rf"{LOG_LINE_PREFIX}\[[\w:.]+\]\s*状态变更:\s*pending\s*->\s*(\w+)"
    rf".*?instance:\s*({INSTANCE_PATTERN})"
)
# 新版按日期 + workspace 建文件；旧版是 VSCode 的 window*/exthost 结构
LOG_GLOBS = (
    "CodeBuddyIDE/*/*.log",
    "*/window*/exthost/*/*.log",
)


def now_iso() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


def log_roots() -> list[Path]:
    """返回可能的客户端日志根目录。"""
    override = os.environ.get("CODEBUDDY_LOG_ROOT")
    if override:
        return [Path(override).expanduser()]
    home = Path.home()
    return [
        home / "Library" / "Application Support" / "CodeBuddy CN" / "Logs",
        home / "Library" / "Application Support" / "CodeBuddyExtension" / "Logs",
    ]


def candidate_logs(minutes: float | None = None) -> list[Path]:
    """列出候选日志；给出 minutes 时只保留该时长内被写过的文件，按 mtime 降序。"""
    deadline = time.time() - minutes * 60 if minutes else None
    found: list[tuple[float, Path]] = []
    for root in log_roots():
        if not root.is_dir():
            continue
        for pattern in LOG_GLOBS:
            for path in root.glob(pattern):
                try:
                    mtime = path.stat().st_mtime
                except OSError:
                    continue
                if deadline is not None and mtime < deadline:
                    continue
                found.append((mtime, path))
    found.sort(key=lambda item: item[0], reverse=True)
    return [path for _, path in found]


def newest_log() -> Path | None:
    """最近更新的单个日志文件，供 `--once` 回放使用。"""
    logs = candidate_logs()
    return logs[0] if logs else None


# 判断「新出现的日志」：小且刚被写过，说明它刚开始记录，要从头读，否则会漏掉开头的事件
FRESH_LOG_BYTES = 256 * 1024
FRESH_LOG_SECONDS = 120.0


def open_tailer(path: Path) -> "LogTailer":
    """历史大文件从末尾跟，刚出现的小文件从头读。"""
    try:
        stat = path.stat()
    except OSError:
        return LogTailer(path, from_end=True)
    fresh = stat.st_size <= FRESH_LOG_BYTES and time.time() - stat.st_mtime <= FRESH_LOG_SECONDS
    return LogTailer(path, from_end=not fresh)


class LogTailer:
    """按行增量读取日志，处理文件被轮转或截断的情况。"""

    def __init__(self, path: Path, from_end: bool = True) -> None:
        self.path = path
        self._handle = path.open("r", encoding="utf-8", errors="replace")
        self._inode = path.stat().st_ino
        if from_end:
            self._handle.seek(0, os.SEEK_END)

    def read_new(self) -> list[str]:
        try:
            stat = self.path.stat()
        except OSError:
            return []
        if stat.st_ino != self._inode or stat.st_size < self._handle.tell():
            self.close()
            self._handle = self.path.open("r", encoding="utf-8", errors="replace")
            self._inode = stat.st_ino
        return [line.rstrip("\r") for line in self._handle.read().splitlines()]

    def close(self) -> None:
        if not self._handle.closed:
            self._handle.close()


def play_sound(player: str, sound_file: str) -> None:
    """后台播放提示音，不阻塞监听循环。"""
    if not player or not sound_file:
        return
    if not Path(sound_file).expanduser().exists():
        return
    try:
        subprocess.Popen(
            [player, str(Path(sound_file).expanduser())],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        )
    except OSError as exc:
        print(f"sound skipped: {exc}", file=sys.stderr)


def system_notify(message: str) -> None:
    """可选：通过 osascript 发一条 macOS 系统通知。"""
    script = f'display notification "{message}" with title "CodeBuddy"'
    try:
        subprocess.Popen(
            ["osascript", "-e", script],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        )
    except OSError as exc:
        print(f"notify skipped: {exc}", file=sys.stderr)


def line_age(line: str) -> float | None:
    """日志行写下的时间距现在多少秒；行首没有可解析时间戳时返回 None。"""
    match = LINE_TS_RE.match(line)
    if not match:
        return None
    year, month, day, hour, minute, second, fraction = match.groups()
    microsecond = int(fraction[:6].ljust(6, "0")) if fraction else 0
    try:
        moment = datetime(
            int(year), int(month), int(day), int(hour), int(minute), int(second), microsecond
        )
    except ValueError:
        return None
    return max(0.0, time.time() - moment.timestamp())


def record_path() -> Path:
    """等待确认事件日志的落盘位置。"""
    override = os.environ.get("CODEBUDDY_WATCH_LOG")
    if override:
        return Path(override).expanduser()
    root = os.environ.get("CODEBUDDY_PROJECT_DIR") or os.environ.get("CLAUDE_PROJECT_DIR")
    base = Path(root).expanduser() if root else Path(__file__).resolve().parents[2]
    return base / DEFAULT_LOG_RELATIVE


def write_record(path: Path, record: dict[str, Any]) -> None:
    """只保留最新一次提醒：整份覆盖，避免文件随历史无限增大。"""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(record, ensure_ascii=False) + "\n", encoding="utf-8")
    os.replace(temporary, path)


class ApprovalWatcher:
    """把日志行翻译成「等待确认」事件。"""

    def __init__(
        self,
        grace: float,
        sounds: dict[str, str],
        sound_player: str,
        notify: bool,
        min_interval: float = 1.0,
        max_age: float = 5.0,
    ) -> None:
        self.grace = grace
        self.sounds = sounds
        self.sound_player = sound_player
        self.notify = notify
        self.min_interval = min_interval
        # 「请求用户确认」的信号超过这个秒数就不再响：客户端缓冲写盘时，
        # 一个早该点掉的确认框可能在你已经点完之后才被读到。
        self.max_age = max_age
        self.pending: dict[str, float] = {}
        self.tools: dict[str, str] = {}
        self.alerted: set[str] = set()
        self.last_played: dict[str, float] = {}

    def feed(self, line: str) -> None:
        """处理一行日志：优先用「请求用户确认」精确信号，pending 停留仅作兜底。"""
        leave = LEAVE_RE.search(line)
        if leave:
            instance = leave.group(2)
            self.pending.pop(instance, None)
            self.tools.pop(instance, None)
            self.alerted.discard(instance)
            return
        request = REQUEST_RE.search(line)
        if request:
            instance = request.group(1)
            tool = request.group(2) or self.tools.get(instance, "")
            self.pending.pop(instance, None)
            self._emit(
                instance,
                "user_confirm_requested",
                f"requested:{instance}",
                0,
                tool,
                stale=self._stale(line),
            )
            return
        pending = PENDING_RE.search(line)
        if pending:
            instance = pending.group(1)
            self.pending.setdefault(instance, time.monotonic())
            prefix = TOOL_PREFIX_RE.search(line)
            if prefix:
                self.tools.setdefault(instance, prefix.group(1))

    def _stale(self, line: str) -> bool:
        """日志行自带的时间已经过去太久，说明这条提醒早就过期了。"""
        if self.max_age <= 0:
            return False
        age = line_age(line)
        return age is not None and age > self.max_age

    def _emit(
        self,
        key: str,
        reason: str,
        detail: str,
        waited_ms: int,
        tool: str = "",
        stale: bool = False,
    ) -> None:
        if key in self.alerted:
            return
        self.alerted.add(key)
        slot = SOUND_SLOT_BY_REASON.get(reason, "fallback")
        sound_file = self.sounds.get(slot, "")
        muted = self._too_soon(slot)
        record: dict[str, Any] = {
            "ts": now_iso(),
            "event": "approval_wait",
            "reason": f"{reason}_stale" if stale else reason,
            "detail": detail,
            "waited_ms": waited_ms,
            "sound": "" if stale else (Path(sound_file).name if sound_file else ""),
        }
        if tool:
            record["tool"] = tool
        if stale:
            record["muted"] = "stale"
        elif muted:
            record["muted"] = True
        write_record(record_path(), record)
        if stale or muted:
            return
        self.last_played[slot] = time.monotonic()
        play_sound(self.sound_player, sound_file)
        if self.notify:
            system_notify(f"CodeBuddy 等待你确认：{tool}" if tool else "CodeBuddy 正在等待你确认操作")

    def _too_soon(self, slot: str) -> bool:
        """同类音效在 min_interval 内只响一次，避免并发调用连成一片。"""
        if self.min_interval <= 0:
            return False
        last = self.last_played.get(slot)
        return last is not None and time.monotonic() - last < self.min_interval

    def expire(self) -> None:
        """pending 超过 grace 仍未流转，判定为等待用户确认。"""
        now = time.monotonic()
        for instance, started in list(self.pending.items()):
            waited = now - started
            if waited < self.grace:
                continue
            self.pending.pop(instance, None)
            tool = self.tools.get(instance, "")
            self._emit(instance, "pending_timeout", f"waiting:{instance}", int(waited * 1000), tool)

    def flush_pending(self) -> None:
        """一次性模式：把剩余 pending 一律视为等待确认。"""
        for instance in list(self.pending):
            self.pending.pop(instance, None)
            tool = self.tools.get(instance, "")
            self._emit(instance, "pending_at_eof", f"waiting:{instance}", 0, tool)


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="监听 CodeBuddy 日志，在等待你确认时响铃")
    parser.add_argument("--log", default=None, help="指定日志文件，默认自动发现最新")
    parser.add_argument("--grace", type=float, default=0.6, help="进入 pending 后等待确认的宽限秒数")
    parser.add_argument("--poll", type=float, default=0.2, help="轮询间隔秒数")
    parser.add_argument(
        "--sound-requested",
        default=None,
        help=f"确认框弹出时的音效，默认 {DEFAULT_SOUND_REQUESTED}",
    )
    parser.add_argument(
        "--sound-fallback",
        default=None,
        help=f"pending 停留兜底判定的音效，默认 {DEFAULT_SOUND_FALLBACK}",
    )
    parser.add_argument(
        "--sound-file",
        default=None,
        help="兼容旧参数：等价于同时指定 --sound-requested 与 --sound-fallback",
    )
    parser.add_argument("--sound-player", default=DEFAULT_SOUND_PLAYER)
    parser.add_argument(
        "--min-interval",
        type=float,
        default=1.0,
        help="同类音效的最小间隔秒数，0 表示每次都响",
    )
    parser.add_argument("--notify", action="store_true", help="额外发送 macOS 系统通知")
    parser.add_argument("--once", action="store_true", help="处理既有内容后退出，用于测试")
    parser.add_argument(
        "--window-minutes",
        type=float,
        default=30.0,
        help="只跟踪最近该分钟数内写过的日志，多个窗口/workspace 会同时跟踪（0 表示不限时间）",
    )
    parser.add_argument(
        "--max-age",
        type=float,
        default=5.0,
        help="确认框信号超过该秒数才被读到就不再响铃（客户端缓冲写盘，防止事后补响；0 表示不限制）",
    )
    return parser.parse_known_args(argv)[0]


def sound_settings(args: argparse.Namespace) -> dict[str, str]:
    """把命令行参数收敛成「档位 -> 音效文件」映射。"""
    requested = args.sound_requested or args.sound_file or DEFAULT_SOUND_REQUESTED
    fallback = args.sound_fallback or args.sound_file or DEFAULT_SOUND_FALLBACK
    return {"requested": requested, "fallback": fallback}


def main() -> int:
    args = parse_args(sys.argv[1:])
    watcher = ApprovalWatcher(
        args.grace,
        sound_settings(args),
        args.sound_player,
        args.notify,
        args.min_interval,
        args.max_age,
    )

    if args.once:
        target = Path(args.log).expanduser() if args.log else newest_log()
        if target is None or not target.is_file():
            print("log not found", file=sys.stderr)
            return 0
        tailer = LogTailer(target, from_end=False)
        try:
            for line in tailer.read_new():
                watcher.feed(line)
            watcher.flush_pending()
        finally:
            tailer.close()
        return 0

    explicit = Path(args.log).expanduser() if args.log else None
    tailers: dict[Path, LogTailer] = {}
    try:
        while True:
            if explicit is not None:
                targets = [explicit] if explicit.is_file() else []
            else:
                targets = candidate_logs(args.window_minutes)
            # 不再活跃的文件及时关闭，避免同时跟踪几十个历史日志
            for path in list(tailers):
                if path not in targets:
                    tailers.pop(path).close()
            for path in targets:
                if path not in tailers:
                    try:
                        tailers[path] = open_tailer(path)
                    except OSError:
                        continue
                for line in tailers[path].read_new():
                    watcher.feed(line)
            watcher.expire()
            time.sleep(args.poll)
    except KeyboardInterrupt:
        return 0
    finally:
        for tailer in tailers.values():
            tailer.close()


if __name__ == "__main__":
    raise SystemExit(main())
