#!/usr/bin/env python3
"""SessionStart hook：确保 `approval_watch.py --follow` 正在运行。

为什么需要：
    `approval_watch.py` 是旁路监听进程，Hook 无法让它常驻，只能每次会话开始时补一次。
    它不随客户端重启恢复，靠手工 `nohup` 启动时容易留下孤儿进程
    （历史上出现过多实例同时追加写 `approvals.jsonl`）。

判断顺序：
    1. 读 `watch.pid`，进程存在且命令行确实是 `approval_watch.py` → 直接复用；
    2. PID 已消失或命令行不匹配（PID 被系统复用）→ 扫描现有进程，
       找到真正的 watcher 就接管并覆盖 `watch.pid`，避免重复启动；
    3. 一个都没有 → 启动新的 `--follow`，覆盖 `watch.pid`。

行为约束：
    不写 stdout（SessionStart 的 stdout 可能被当作上下文），始终退出码 0，
    失败只写 stderr；用 `flock` 串行化，避免并发会话各起一个。
"""

from __future__ import annotations

import argparse
import fcntl
import json
import os
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

DEFAULT_WATCH_RELATIVE = Path(".codebuddy") / "hooks" / "approval_watch.py"
DEFAULT_PID_RELATIVE = Path(".codebuddy") / "records" / "runtime" / "watch.pid"
DEFAULT_OUT_RELATIVE = Path(".codebuddy") / "records" / "runtime" / "watch.out"
LOCK_WAIT_SECONDS = 2.0


def read_payload() -> dict[str, Any]:
    """读取 stdin 的 Hook JSON；非 JSON、空输入一律当作空 payload。"""
    if sys.stdin.isatty():
        return {}
    raw = sys.stdin.read()
    if not raw.strip():
        return {}
    try:
        payload = json.loads(raw)
    except (json.JSONDecodeError, ValueError):
        return {}
    return payload if isinstance(payload, dict) else {}


def resolve_root(payload: dict[str, Any]) -> Path:
    """按环境变量、payload.cwd、脚本位置的顺序推断项目根目录。"""
    for key in ("CODEBUDDY_PROJECT_DIR", "CLAUDE_PROJECT_DIR"):
        value = os.environ.get(key)
        if value:
            return Path(value).expanduser()
    cwd = payload.get("cwd")
    if isinstance(cwd, str) and cwd.strip():
        return Path(cwd).expanduser()
    return Path(__file__).resolve().parents[2]


def read_pid(path: Path) -> int:
    """读 pid 文件；缺失、非数字或越界都返回 0。"""
    try:
        text = path.read_text(encoding="utf-8").strip()
    except OSError:
        return 0
    try:
        pid = int(text.split()[0])
    except (ValueError, IndexError):
        return 0
    return pid if pid > 1 else 0


def pid_alive(pid: int) -> bool:
    """信号 0 探测：进程存在返回 True，权限不足也视为存在。"""
    if pid <= 1:
        return False
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    except OSError:
        return False
    return True


def process_command(pid: int) -> str:
    """读取进程的完整命令行，用于排除 PID 复用。"""
    try:
        result = subprocess.run(
            ["ps", "-p", str(pid), "-o", "command="],
            capture_output=True,
            text=True,
            timeout=3,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return ""
    return result.stdout.strip()


def is_our_watcher(pid: int, script: Path) -> bool:
    """进程存活且命令行里带**本项目的** watcher 路径，才算自己的监听进程。

    只比对文件名（`approval_watch.py`）会在 `.codebuddy` 被整体拷贝到另一个项目后
    误判：那边正在跑的 watcher 路径不同，却被当成本项目的复用，结果本项目的
    `approvals.jsonl` 永远没人写。所以必须比对完整脚本路径。
    """
    if not pid_alive(pid):
        return False
    command = process_command(pid)
    return str(script) in command


def find_running(script: Path) -> int:
    """扫描全部进程，返回本项目 watcher 的 PID；找不到返回 0。

    同样按完整路径匹配，避免接管其他项目（拷贝出去的副本）的监听进程。
    """
    try:
        result = subprocess.run(
            ["ps", "-eww", "-o", "pid=,command="],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return 0
    own = os.getpid()
    for line in result.stdout.splitlines():
        stripped = line.strip()
        if not stripped:
            continue
        parts = stripped.split(None, 1)
        if len(parts) != 2:
            continue
        try:
            pid = int(parts[0])
        except ValueError:
            continue
        if pid == own:
            continue
        if str(script) in parts[1]:
            return pid
    return 0


def write_pid(path: Path, pid: int) -> None:
    """原子覆盖 pid 文件，避免读到半截内容。"""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(f"{pid}\n", encoding="utf-8")
    os.replace(temporary, path)


def launch(python: str, script: Path, out_path: Path, root: Path) -> int:
    """以独立会话启动 watcher，输出追加到 watch.out；返回子进程 PID。"""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    handle = out_path.open("ab")
    try:
        process = subprocess.Popen(
            [python, str(script), "--follow"],
            stdin=subprocess.DEVNULL,
            stdout=handle,
            stderr=subprocess.STDOUT,
            start_new_session=True,
            cwd=str(root),
        )
    finally:
        handle.close()
    return process.pid


def ensure_watcher(
    python: str,
    script: Path,
    pid_path: Path,
    out_path: Path,
    root: Path,
) -> tuple[str, int]:
    """返回 (动作, PID)，动作为 reuse / adopt / start。"""
    recorded = read_pid(pid_path)
    if recorded and is_our_watcher(recorded, script):
        return "reuse", recorded

    existing = find_running(script)
    if existing:
        write_pid(pid_path, existing)
        return "adopt", existing

    pid = launch(python, script, out_path, root)
    write_pid(pid_path, pid)
    return "start", pid


def acquire_lock(pid_path: Path):
    """串行化并发会话；拿不到锁返回 None，调用方直接退出。"""
    pid_path.parent.mkdir(parents=True, exist_ok=True)
    handle = open(str(pid_path) + ".lock", "a+", encoding="utf-8")
    deadline = time.monotonic() + LOCK_WAIT_SECONDS
    while True:
        try:
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            return handle
        except OSError:
            if time.monotonic() >= deadline:
                handle.close()
                return None
            time.sleep(0.05)


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="确保旁路监听进程在运行")
    parser.add_argument("--script", default=None, help="watcher 脚本路径，默认 .codebuddy/hooks/approval_watch.py")
    parser.add_argument("--python", default=sys.executable, help="启动 watcher 使用的解释器")
    parser.add_argument(
        "--pid-file", default=None, help="pid 文件路径，默认 .codebuddy/records/runtime/watch.pid"
    )
    parser.add_argument(
        "--out-file", default=None, help="标准输出重定向文件，默认 .codebuddy/records/runtime/watch.out"
    )
    return parser.parse_known_args(argv)[0]


def main() -> int:
    args = parse_args(sys.argv[1:])
    try:
        payload = read_payload()
        root = resolve_root(payload)
        script = Path(args.script).expanduser() if args.script else root / DEFAULT_WATCH_RELATIVE
        pid_path = (
            Path(args.pid_file).expanduser()
            if args.pid_file
            else Path(os.environ.get("CODEBUDDY_WATCH_PID") or root / DEFAULT_PID_RELATIVE).expanduser()
        )
        out_path = (
            Path(args.out_file).expanduser()
            if args.out_file
            else Path(os.environ.get("CODEBUDDY_WATCH_OUT") or root / DEFAULT_OUT_RELATIVE).expanduser()
        )
        if not script.is_file():
            print(f"approval watch boot skipped: missing {script}", file=sys.stderr)
            return 0

        lock = acquire_lock(pid_path)
        if lock is None:
            print(
                "approval watch boot skipped: another session holds the lock",
                file=sys.stderr,
            )
            return 0
        try:
            action, pid = ensure_watcher(args.python, script, pid_path, out_path, root)
        finally:
            fcntl.flock(lock, fcntl.LOCK_UN)
            lock.close()
        print(f"approval watch {action}: pid {pid}", file=sys.stderr)
    except Exception as exc:  # 启动失败不得中断会话
        print(f"approval watch boot skipped: {exc}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
