#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""noo-pages.py — Noochemist 个人主页（GitHub Pages）多仓库状态检查与自动推送。

仓库关系：
- zsdiary(diary): 文章内容源，Blog/ 以 Hugo module 挂载到 Noochemist；push 触发 Actions 通知 Noochemist。
- Noogo_theme: 主题集合仓库（HugoMedia 为其子目录，由 Actions subtree push 到 HugoMedia 仓库）；push 触发 Actions 通知 Noochemist。
- Noochemist: GitHub Pages 站点仓库；push 触发 Actions 拉取 diary 与 HugoMedia 并部署页面。

每个仓库均有 github / gitcode / gitee 三个远程，需同步推送。
"""

import argparse
import os
import shutil
import subprocess
import sys
import textwrap
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

HOME = os.path.expanduser("~")
ZSCODES = os.path.join(HOME, "zscodes")

REPOS = [
    {
        "name": "diary (zsdiary)",
        "path": os.path.join(ZSCODES, "zsdiary"),
        "remotes": ["github", "gitcode", "gitee"],
    },
    {
        "name": "Noogo_theme",
        "path": os.path.join(ZSCODES, "Noogo_theme"),
        "remotes": ["github", "gitcode", "gitee"],
    },
    {
        "name": "Noochemist",
        "path": os.path.join(ZSCODES, "Noochemist"),
        "remotes": ["github", "gitcode", "gitee"],
    },
]

# 三栏布局宽度：仓库名 | 提交状态 | 未提交改动
COL_NAME = 16
COL_STATUS = 36
# 表格总宽上下限：探测到的终端宽度可能大于实际可视宽度，超出上限会被窗口二次折断
WIDTH_MAX = 100
WIDTH_MIN = 80


def run_git(path, *args, timeout=60):
    try:
        p = subprocess.run(
            ["git", "-C", path] + list(args),
            capture_output=True, text=True, timeout=timeout,
        )
        return p.returncode, (p.stdout or "").strip(), (p.stderr or "").strip()
    except subprocess.TimeoutExpired:
        return 1, "", f"命令超时（>{timeout}s）"
    except FileNotFoundError:
        return 1, "", "未找到 git 命令"


def dwidth(s):
    """字符串显示宽度：全角/汉字按 2 计；模糊宽度字符（·、… 等）在中文终端字体中按 2 渲染，同样按 2 计。"""
    return sum(2 if unicodedata.east_asian_width(c) in ("F", "W", "A") else 1 for c in s)


def fit(s, width):
    """按显示宽度截断（超长加 ...）并右侧补空格到指定宽度。"""
    if dwidth(s) > width:
        out, w = "", 0
        for c in s:
            cw = dwidth(c)
            if w + cw > width - 3:
                break
            out += c
            w += cw
        s = out + "..."
    return s + " " * (width - dwidth(s))


def current_branch(path):
    rc, out, _ = run_git(path, "rev-parse", "--abbrev-ref", "HEAD")
    return out if rc == 0 else "?"


def remote_branch_exists(path, remote, branch):
    rc, _, _ = run_git(path, "rev-parse", "--verify", "--quiet",
                       f"{remote}/{branch}")
    return rc == 0


def ahead_behind(path, remote, branch):
    rc, out, _ = run_git(path, "rev-list", "--left-right", "--count",
                         f"{remote}/{branch}...HEAD")
    if rc != 0:
        return None, None
    behind, ahead = out.split()
    return int(ahead), int(behind)


def dirty_files(path):
    rc, out, _ = run_git(path, "status", "--porcelain")
    if rc != 0 or not out:
        return []
    return [line for line in out.splitlines() if line.strip()]


def last_commit(path):
    """返回 (短哈希, 日期, 主题) 三元组。"""
    rc, out, _ = run_git(path, "log", "-1", "--format=%h|%ad|%s",
                         "--date=format:%m-%d %H:%M")
    if rc != 0 or not out:
        return "", "", "(无提交记录)"
    parts = out.split("|", 2)
    while len(parts) < 3:
        parts.append("")
    return parts[0], parts[1], parts[2]


def stash_count(path):
    rc, out, _ = run_git(path, "stash", "list")
    return len(out.splitlines()) if rc == 0 and out else 0


def collect_status(repo):
    path = repo["path"]
    st = {
        "repo": repo,
        "branch": None,
        "dirty": [],
        "ahead": None,
        "behind": None,
        "upstream": None,
        "last_hash": "",
        "last_date": "",
        "last_subject": "",
        "stash": 0,
        "error": None,
    }
    if not os.path.isdir(os.path.join(path, ".git")):
        st["error"] = f"路径不存在或不是 git 仓库: {path}"
        return st
    st["branch"] = current_branch(path)
    st["dirty"] = dirty_files(path)
    st["last_hash"], st["last_date"], st["last_subject"] = last_commit(path)
    st["stash"] = stash_count(path)
    branch = st["branch"]
    for remote in ("github", "origin"):
        if remote_branch_exists(path, remote, branch):
            st["upstream"] = f"{remote}/{branch}"
            st["ahead"], st["behind"] = ahead_behind(path, remote, branch)
            break
    return st


def sync_text(st):
    """左侧「提交状态」第 1 行：分支与远程同步情况。分隔符用 ASCII，保证与中文混合时宽度可精确计算。"""
    if st["upstream"] is None:
        return f"{st['branch']} - 未设置上游"
    parts = []
    if st["ahead"]:
        parts.append(f"领先 {st['ahead']}")
    if st["behind"]:
        parts.append(f"落后 {st['behind']}")
    if parts:
        return f"{st['branch']} - {'/'.join(parts)} ({st['upstream']})"
    return f"{st['branch']} - 与 {st['upstream']} 同步"


def commit_text(st):
    """左侧「提交状态」第 2 行：最近提交。"""
    return f"{st['last_hash']} {st['last_date']} {st['last_subject']}".strip()


def wrap_text(s, width, indent="  "):
    """按显示宽度自适应折行（不截断、不丢信息），续行加缩进。"""
    segs, cur, w, limit = [], "", 0, width
    for c in s:
        cw = dwidth(c)
        if w + cw > limit:
            segs.append(cur)
            cur, w = "", 0
            limit = width - dwidth(indent)
        cur += c
        w += cw
    segs.append(cur)
    return [segs[0]] + [indent + seg for seg in segs[1:]]


def change_lines(st, width):
    """右侧「改动」列的各行：保留 git 原生代号（M=已修改，??=未跟踪），长路径折行显示全部。"""
    lines = []
    if st["error"]:
        return [st["error"]]
    dirty = st["dirty"]
    if dirty:
        for line in dirty:
            lines.extend(wrap_text(line.strip(), width - 2, indent="    "))
        if st["stash"]:
            lines.append(f"另有 {st['stash']} 条 stash")
    else:
        lines.append("（工作区干净）")
        if st["stash"]:
            lines.append(f"有 {st['stash']} 条 stash")
    return lines


def status_rows(st, col_status, col_change):
    """一个仓库的表格行：[(左列, 中列, 右列), ...]，各列内容自适应折行。"""
    name = st["repo"]["name"]
    if st["error"]:
        return [(fit(name, COL_NAME), fit(st["error"], col_status + col_change + 1), "")]
    mid = wrap_text(sync_text(st), col_status) + wrap_text(commit_text(st), col_status)
    right = [fit(" " + line, col_change) for line in change_lines(st, col_change)]
    row_count = max(2, len(mid), len(right))
    left = [fit(name, COL_NAME)]
    rows = []
    for i in range(row_count):
        l = left[i] if i < len(left) else fit("", COL_NAME)
        m = fit(mid[i], col_status) if i < len(mid) else fit("", col_status)
        r = right[i] if i < len(right) else fit("", col_change)
        rows.append((l, m, r))
    return rows


def layout(total):
    """根据终端总宽分配中列与右列宽度，返回 (col_status, col_change)。"""
    col_change = total - COL_NAME - COL_STATUS - 6
    if col_change < 30:
        col_change = 30
        col_status = max(28, total - COL_NAME - col_change - 6)
    else:
        col_status = COL_STATUS
    return col_status, col_change


def print_status(width_override=None):
    exit_code = 0
    cols = shutil.get_terminal_size((WIDTH_MAX, 24)).columns
    if width_override:
        total = max(width_override, WIDTH_MIN)
    else:
        total = max(min(cols, WIDTH_MAX), WIDTH_MIN)
    col_status, col_change = layout(total)
    header = (fit("仓库", COL_NAME), fit("提交状态", col_status),
              fit("未提交改动", col_change))
    # ┼ 必须与数据行 │ 落在同一显示列：│ 在第 COL_NAME 列与第 COL_NAME+1+col_status 列
    # （即 l 恰好 COL_NAME 宽后紧跟 │），所以首段破折号数为 COL_NAME、中段为 col_status
    sep = "─" * COL_NAME + "┼" + "─" * col_status + "┼" + "─" * col_change
    print(f"Noochemist 个人主页仓库状态  {datetime.now():%Y-%m-%d %H:%M}")
    print(sep)
    print("│".join(header))
    print(sep)
    with ThreadPoolExecutor(max_workers=len(REPOS)) as pool:
        all_st = list(pool.map(collect_status, REPOS))
    for st in all_st:
        if st["dirty"] or st["ahead"] or st["behind"] or st["error"]:
            exit_code = 1
        for l, m, r in status_rows(st, col_status, col_change):
            print(f"{l}│{m}│{r}")
        print(sep)
    note = ("说明: diary / Noogo_theme 推送后由 Actions 触发 Noochemist 拉取更新；"
            "Noochemist 推送后 Actions 拉取 diary 与 HugoMedia 并部署 GitHub Pages。")
    print(textwrap.fill(note, width=total, subsequent_indent="  "))
    return exit_code


def commit_all(path, message):
    run_git(path, "add", "-A")
    rc, out, err = run_git(path, "commit", "-m", message)
    if rc == 0:
        first = out.splitlines()[0] if out else "已提交"
        print(f"    提交成功: {first}")
        return True
    if "nothing to commit" in (out + err):
        print("    没有可提交的改动，跳过提交")
        return True
    print(f"    提交失败: {err or out}")
    return False


def push_repo(repo, branch):
    """并行推送同一仓库的全部远程（各远程互不依赖），返回 [(remote, ok, err), ...]。"""
    remotes = repo["remotes"]

    def _push(remote):
        rc, out, err = run_git(repo["path"], "push", remote, branch, timeout=300)
        return remote, rc == 0, (err or out)

    with ThreadPoolExecutor(max_workers=len(remotes)) as pool:
        return list(pool.map(_push, remotes))


def report_push(repo, branch, results):
    """打印单个仓库的推送结果，返回是否全部成功。"""
    ok_all = True
    print(f"  [{repo['name']}] {branch}:")
    for remote, ok, err in results:
        if ok:
            print(f"    push {remote} 成功")
        else:
            ok_all = False
            print(f"    push {remote} 失败: {err}")
    return ok_all


def cmd_update(args):
    exit_code = 0
    print(f"== 自动推送更新  {datetime.now():%Y-%m-%d %H:%M} ==")
    pending = []
    for repo in REPOS:
        print(f"\n[{repo['name']}]")
        st = collect_status(repo)
        if st["error"]:
            print(f"  !! {st['error']}")
            exit_code = 1
            continue
        branch = st["branch"]
        acted = False
        tracked_dirty = [d for d in st["dirty"] if not d.strip().startswith("??")]
        if tracked_dirty:
            if args.message:
                if not commit_all(repo["path"], args.message):
                    exit_code = 1
                    continue
                acted = True
            else:
                print("  有未提交改动且未提供 -m 提交信息，跳过该仓库:")
                for line in tracked_dirty[:10]:
                    print(f"    {line.strip()}")
                exit_code = 1
                continue
        elif st["dirty"]:
            print("  仅有未跟踪文件（不影响推送），继续")
        ahead, behind = st["ahead"], st["behind"]
        if behind:
            print(f"  本地落后 {st['upstream']} {behind} 个提交，跳过推送，请先处理")
            exit_code = 1
            continue
        if ahead or acted or args.all:
            print(f"  待推送: {', '.join(repo['remotes'])}")
            pending.append((repo, branch))
        else:
            print("  无需推送（工作区干净且与远程同步）")
    if pending:
        print(f"\n并行推送 {len(pending)} 个仓库（仓库间并行，仓库内各远程也并行）:")
        with ThreadPoolExecutor(max_workers=len(pending)) as pool:
            results = list(pool.map(lambda rb: push_repo(rb[0], rb[1]), pending))
        for (repo, branch), res in zip(pending, results):
            if not report_push(repo, branch, res):
                exit_code = 1
    print("\n完成。任一仓库推送都会触发 GitHub Actions 重新拉取并部署 GitHub Pages"
          "（可在各仓库 Actions 页查看进度）。")
    return exit_code


def cmd_deploy(_args):
    """仅推送 Noochemist，触发 Actions 重新拉取 diary/HugoMedia 并部署页面。"""
    repo = REPOS[2]
    st = collect_status(repo)
    print(f"== 重新部署（仅推送 Noochemist） {datetime.now():%Y-%m-%d %H:%M} ==")
    if st["error"]:
        print(f"!! {st['error']}")
        return 1
    if st["behind"]:
        print(f"!! 本地落后 {st['upstream']} {st['behind']} 个提交，请先拉取")
        return 1
    res = push_repo(repo, st["branch"])
    return 0 if report_push(repo, st["branch"], res) else 1


def main():
    parser = argparse.ArgumentParser(
        prog="noo-pages.py",
        description="Noochemist 个人主页（GitHub Pages）多仓库状态检查与自动推送",
        epilog=("任一仓库 push 都会触发 GitHub Actions 重新拉取并部署 GitHub Pages。"
                "推送 github / gitcode / gitee 三个远程：仓库间与仓库内远程均为并行。"),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("-s", "--status", action="store_true",
                      help="检查 3 个本地仓库状态")
    mode.add_argument("-u", "--update", action="store_true",
                      help="依次提交（若有 -m）并并行推送有更新的仓库")
    mode.add_argument("-d", "--deploy", action="store_true",
                      help="仅推送 Noochemist，触发 Actions 重新部署 GitHub Pages")
    parser.add_argument("-m", "--message", metavar="MSG",
                        help="与 -u 搭配：提交各仓库未提交改动时使用的提交信息")
    parser.add_argument("--all", action="store_true",
                        help="与 -u 搭配：即使与远程同步也强制推送全部仓库")
    parser.add_argument("-w", "--width", type=int, metavar="COLS",
                        help="手动指定状态表格的输出宽度（列数），默认自动探测并限制在 80~100 之间")
    args = parser.parse_args()

    if (args.message or args.all) and not args.update:
        parser.error("-m 与 --all 仅能与 -u 搭配使用")
    if args.status:
        sys.exit(print_status(args.width))
    if args.update:
        sys.exit(cmd_update(args))
    if args.deploy:
        sys.exit(cmd_deploy(args))
    parser.print_help()


if __name__ == "__main__":
    main()
