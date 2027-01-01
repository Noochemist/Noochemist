#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""auto_pages.py — Noochemist 个人主页（GitHub Pages）多仓库状态检查与自动推送。

仓库关系：
- zsdiary(diary): 文章内容源，Blog/ 以 Hugo module 挂载到 Noochemist；push 触发 Actions 通知 Noochemist。
- Noogo_theme: 主题集合仓库（HugoMedia 为其子目录，由 Actions subtree push 到 HugoMedia 仓库）；push 触发 Actions 通知 Noochemist。
- Noochemist: GitHub Pages 站点仓库；push 触发 Actions 拉取 diary 与 HugoMedia 并部署页面。

每个仓库均有 github / gitcode / gitee 三个远程，需同步推送。
"""

import argparse
import os
import subprocess
import sys
from datetime import datetime

HOME = os.path.expanduser("~")
ZSCODES = os.path.join(HOME, "zscodes")

REPOS = [
    {
        "key": "diary",
        "name": "diary (本地目录 zsdiary)",
        "path": os.path.join(ZSCODES, "zsdiary"),
        "remotes": ["github", "gitcode", "gitee"],
        "role": "文章内容源（Blog/ 以 Hugo module 挂载到 Noochemist），push 触发 Actions 通知 Noochemist 更新 Pages",
    },
    {
        "key": "noogo_theme",
        "name": "Noogo_theme",
        "path": os.path.join(ZSCODES, "Noogo_theme"),
        "remotes": ["github", "gitcode", "gitee"],
        "role": "主题集合仓库（HugoMedia 子目录由 Actions subtree push 到 HugoMedia 仓库），push 触发 Actions 通知 Noochemist 更新 Pages",
    },
    {
        "key": "noochemist",
        "name": "Noochemist",
        "path": os.path.join(ZSCODES, "Noochemist"),
        "remotes": ["github", "gitcode", "gitee"],
        "role": "GitHub Pages 站点仓库，push 触发 Actions 拉取 diary 与 HugoMedia 并部署",
    },
]


def run_git(path, *args):
    try:
        p = subprocess.run(
            ["git", "-C", path] + list(args),
            capture_output=True, text=True, timeout=60,
        )
        return p.returncode, (p.stdout or "").strip(), (p.stderr or "").strip()
    except subprocess.TimeoutExpired:
        return 1, "", "命令超时"
    except FileNotFoundError:
        return 1, "", "未找到 git 命令"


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
    rc, out, _ = run_git(path, "log", "-1", "--format=%h %ad %s",
                         "--date=format:%Y-%m-%d %H:%M")
    return out if rc == 0 else "(无提交记录)"


def stash_count(path):
    rc, out, _ = run_git(path, "stash", "list")
    return len(out.splitlines()) if rc == 0 and out else 0


def collect_status(repo):
    path = repo["path"]
    st = {
        "repo": repo,
        "exists": os.path.isdir(os.path.join(path, ".git")),
        "branch": None,
        "dirty": [],
        "ahead": None,
        "behind": None,
        "upstream": None,
        "last": None,
        "stash": 0,
        "error": None,
    }
    if not st["exists"]:
        st["error"] = f"路径不存在或不是 git 仓库: {path}"
        return st
    st["branch"] = current_branch(path)
    st["dirty"] = dirty_files(path)
    st["last"] = last_commit(path)
    st["stash"] = stash_count(path)
    branch = st["branch"]
    for remote in ("github", "origin"):
        if remote_branch_exists(path, remote, branch):
            st["upstream"] = f"{remote}/{branch}"
            st["ahead"], st["behind"] = ahead_behind(path, remote, branch)
            break
    return st


def suggest(st):
    tips = []
    if st["error"]:
        return [st["error"]]
    if st["dirty"]:
        tips.append("有未提交改动：先提交（可在 -u 时加 -m 指定提交信息）")
    if st["ahead"]:
        tips.append(f"本地领先远程 {st['ahead']} 个提交：需要推送")
    if st["behind"]:
        tips.append(f"本地落后远程 {st['behind']} 个提交：先 git pull 再处理")
    if st["stash"]:
        tips.append(f"有 {st['stash']} 条 stash 暂存，注意检查")
    if not tips:
        tips.append("工作区干净且与远程同步，无需操作")
    return tips


def print_status():
    exit_code = 0
    print(f"== Noochemist 个人主页仓库状态  {datetime.now():%Y-%m-%d %H:%M} ==")
    for repo in REPOS:
        st = collect_status(repo)
        print(f"\n[{st['repo']['name']}]  {st['repo']['role']}")
        if st["error"]:
            print(f"  !! {st['error']}")
            exit_code = 1
            continue
        print(f"  分支: {st['branch']}   上游: {st['upstream'] or '未设置'}")
        print(f"  最近提交: {st['last']}")
        if st["dirty"]:
            print(f"  未提交改动 {len(st['dirty'])} 处:")
            for line in st["dirty"][:15]:
                print(f"    {line}")
            if len(st["dirty"]) > 15:
                print(f"    ... 共 {len(st['dirty'])} 处")
        else:
            print("  工作区干净")
        ab = []
        if st["ahead"]:
            ab.append(f"领先 {st['ahead']}")
        if st["behind"]:
            ab.append(f"落后 {st['behind']}")
        if ab:
            print(f"  与 {st['upstream']} 差异: {'，'.join(ab)}")
            exit_code = 1
        for tip in suggest(st):
            print(f"  建议: {tip}")
    print("\n说明: diary / Noogo_theme 推送后由 Actions 触发 Noochemist 拉取更新；"
          "Noochemist 推送后 Actions 拉取 diary 与 HugoMedia 并部署 GitHub Pages。")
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
    ok_all = True
    for remote in repo["remotes"]:
        rc, out, err = run_git(repo["path"], "push", remote, branch)
        if rc == 0:
            print(f"    push {remote}/{branch} 成功")
        else:
            ok_all = False
            print(f"    push {remote}/{branch} 失败: {err or out}")
    return ok_all


def cmd_update(args):
    exit_code = 0
    print(f"== 自动推送更新  {datetime.now():%Y-%m-%d %H:%M} ==")
    for repo in REPOS:
        print(f"\n[{repo['name']}]")
        st = collect_status(repo)
        if st["error"]:
            print(f"  !! {st['error']}")
            exit_code = 1
            continue
        branch = st["branch"]
        acted = False
        if st["dirty"]:
            if args.message:
                if not commit_all(repo["path"], args.message):
                    exit_code = 1
                    continue
                acted = True
            else:
                print(f"  有未提交改动且未提供 -m 提交信息，跳过该仓库:")
                for line in st["dirty"][:10]:
                    print(f"    {line}")
                exit_code = 1
                continue
        ahead, behind = st["ahead"], st["behind"]
        if behind:
            print(f"  本地落后 {st['upstream']} {behind} 个提交，跳过推送，请先处理")
            exit_code = 1
            continue
        if ahead or acted or args.all:
            print(f"  推送到 {', '.join(repo['remotes'])}:")
            if not push_repo(repo, branch):
                exit_code = 1
        else:
            print("  无需推送（工作区干净且与远程同步）")
    print("\n完成。GitHub Actions 将按依赖链自动更新 GitHub Pages"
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
    print(f"推送到 {', '.join(repo['remotes'])}:")
    return 0 if push_repo(repo, st["branch"]) else 1


def main():
    parser = argparse.ArgumentParser(
        prog="auto_pages.py",
        description="Noochemist 个人主页（GitHub Pages）多仓库状态检查与自动推送",
        epilog=("仓库依赖顺序: zsdiary(diary) → Noogo_theme(HugoMedia) → Noochemist(Pages 站点)。"
                "每个仓库同步推送 github / gitcode / gitee 三个远程。"),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("-s", "--status", action="store_true",
                        help="检查 3 个本地仓库状态并给出下一步建议")
    parser.add_argument("-u", "--update", action="store_true",
                        help="按依赖顺序提交（若有 -m）并推送有更新的仓库")
    parser.add_argument("-d", "--deploy", action="store_true",
                        help="仅推送 Noochemist，触发 Actions 重新部署 GitHub Pages")
    parser.add_argument("-m", "--message", metavar="MSG",
                        help="与 -u 搭配：提交各仓库未提交改动时使用的提交信息")
    parser.add_argument("--all", action="store_true",
                        help="与 -u 搭配：即使与远程同步也强制推送全部仓库")
    args = parser.parse_args()

    if args.status:
        sys.exit(print_status())
    if args.update:
        sys.exit(cmd_update(args))
    if args.deploy:
        sys.exit(cmd_deploy(args))
    parser.print_help()


if __name__ == "__main__":
    main()
