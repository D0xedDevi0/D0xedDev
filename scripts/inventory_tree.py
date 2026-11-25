#!/usr/bin/env python3
"""Inventory a filesystem tree and report drift.

Answers: how big is each tree, what is git-tracked vs orphaned, which files look
like credentials and sit outside a sanctioned store, and what changed recently.

Never reads file contents; never prints a credential value. Names, sizes, modes
and mtimes only.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import time
from collections import defaultdict
from datetime import datetime, timezone

SKIP_DIRS = {".git", "node_modules", "__pycache__", ".venv", "venv", ".next",
             "dist", "build", ".cache", ".mypy_cache", ".pytest_cache", ".ruff_cache"}

CRED_PAT = re.compile(
    r"(^|/)(\.env(\..+)?|\.npmrc|\.netrc|id_rsa|id_ed25519|.*\.pem|.*\.key|.*\.p12|"
    r".*secret.*|.*token.*|.*credential.*|\.cdp_api_key\.json)$", re.I)

SANCTIONED = ("/opt/data/.secrets", "/opt/data/.hermes/hermes-vault-data",
              "/opt/data/.ssh", "/opt/data/.xurl")


def human(n: int) -> str:
    for unit in ("B", "KB", "MB", "GB", "TB"):
        if n < 1024 or unit == "TB":
            return f"{n:.1f}{unit}" if unit != "B" else f"{n}B"
        n /= 1024.0
    return f"{n:.1f}TB"


def git(path: str, *args: str) -> str:
    try:
        return subprocess.run(["git", "-C", path, *args], capture_output=True,
                              text=True, timeout=60).stdout.strip()
    except Exception:
        return ""


def repo_facts(path: str) -> dict:
    porcelain = git(path, "status", "--porcelain", "--untracked-files=normal")
    lines = [l for l in porcelain.splitlines() if l.strip()]
    untracked = [l[3:] for l in lines if l.startswith("??")]
    return {
        "remote": git(path, "remote", "get-url", "origin"),
        "branch": git(path, "rev-parse", "--abbrev-ref", "HEAD"),
        "head": git(path, "rev-parse", "--short", "HEAD"),
        "last_commit": git(path, "log", "-1", "--format=%cs %s")[:160],
        "tracked_files": len(git(path, "ls-files").splitlines()),
        "dirty": len([l for l in lines if not l.startswith("??")]),
        "untracked": len(untracked),
        "untracked_sample": untracked[:40],
    }


def walk(root: str) -> dict:
    dir_size = defaultdict(int)
    dir_files = defaultdict(int)
    files = []
    creds = []
    stack = [(root, 0)]
    seen = 0
    while stack:
        d, depth = stack.pop()
        try:
            entries = list(os.scandir(d))
        except (PermissionError, OSError):
            continue
        for e in entries:
            seen += 1
            try:
                if e.is_dir(follow_symlinks=False):
                    if e.name in SKIP_DIRS:
                        continue
                    stack.append((e.path, depth + 1))
                    continue
                if not e.is_file(follow_symlinks=False):
                    continue
                st = e.stat(follow_symlinks=False)
            except OSError:
                continue
            parent = os.path.dirname(e.path)
            dir_size[parent] += st.st_size
            dir_files[parent] += 1
            files.append((e.path, st.st_size, st.st_mtime))
            if CRED_PAT.search(e.path) and not any(e.path.startswith(s) for s in SANCTIONED):
                creds.append((e.path, st.st_size, st.st_mtime, oct(st.st_mode & 0o777)))
    agg = defaultdict(int)
    aggf = defaultdict(int)
    for d, s in dir_size.items():
        p = d
        while True:
            agg[p] += s
            aggf[p] += dir_files[d]
            if p == root or len(p) <= len(root):
                break
            p = os.path.dirname(p)
    return {"total_bytes": agg.get(root, 0), "file_count": len(files),
            "scanned_entries": seen, "files": files, "dir_sizes": dict(agg),
            "dir_counts": dict(aggf), "creds": creds}


def find_repos(root: str, max_depth: int = 4) -> list:
    out = []
    root_depth = root.rstrip("/").count("/")
    for dirpath, dirnames, _ in os.walk(root):
        depth = dirpath.count("/") - root_depth
        if depth > max_depth:
            dirnames[:] = []
            continue
        dirnames[:] = [d for d in dirnames if d not in ("node_modules", ".venv", "venv")]
        try:
            if ".git" in os.listdir(dirpath):
                out.append(dirpath)
        except OSError:
            continue
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("root")
    ap.add_argument("--out", required=True)
    ap.add_argument("--repos", action="store_true")
    ap.add_argument("--top", type=int, default=25)
    a = ap.parse_args()
    t0 = time.time()
    w = walk(a.root)
    repos = []
    if a.repos:
        for r in find_repos(a.root):
            repos.append({"path": r, **repo_facts(r)})
    topdirs = sorted(w["dir_sizes"].items(), key=lambda kv: -kv[1])[:a.top]
    topfiles = sorted(w["files"], key=lambda t: -t[1])[:a.top]
    now = time.time()
    recent = sorted([f for f in w["files"] if now - f[2] < 86400], key=lambda t: -t[2])[:40]
    iso = lambda ts: datetime.fromtimestamp(ts, timezone.utc).isoformat(timespec="seconds")
    report = {
        "root": a.root,
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "total_bytes": w["total_bytes"],
        "file_count": w["file_count"],
        "elapsed_s": round(time.time() - t0, 1),
        "top_dirs": [{"path": p, "bytes": s, "human": human(s),
                      "files": w["dir_counts"].get(p, 0)} for p, s in topdirs],
        "top_files": [{"path": p, "bytes": s, "human": human(s), "mtime": iso(m)}
                      for p, s, m in topfiles],
        "recent_24h": [{"path": p, "human": human(s), "mtime": iso(m)} for p, s, m in recent],
        "credential_shaped_files": [{"path": p, "human": human(s), "mode": mode, "mtime": iso(m)}
                                    for p, s, m, mode in sorted(w["creds"], key=lambda t: t[0])],
        "repos": repos,
    }
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    with open(a.out, "w") as fh:
        json.dump(report, fh, indent=1)
    print(json.dumps({k: report[k] for k in ("root", "total_bytes", "file_count", "elapsed_s")}, indent=1))
    print("cred-shaped outside sanctioned stores:", len(report["credential_shaped_files"]))
    print("repos found:", len(repos))
    return 0


if __name__ == "__main__":
    sys.exit(main())
