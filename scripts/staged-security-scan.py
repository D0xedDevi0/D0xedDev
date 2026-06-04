#!/usr/bin/env python3
"""Scan staged added lines for high-risk security anti-patterns.

This is intentionally staged-diff scoped so local runtime receipts and historical
code are not re-litigated during focused build phases.
"""

from __future__ import annotations

import re
import subprocess
import sys
from dataclasses import dataclass


@dataclass(frozen=True)
class Finding:
    name: str
    path: str
    line: str


def build_patterns() -> dict[str, re.Pattern[str]]:
    credential_words = "api_" + "key|secret|password|token|passwd"
    private_marker = "PRIVATE" + " KEY"
    private_identifier = "private" + "Key"
    recovery_phrase = "seed" + " phrase"
    injection_shell = "shell" + "=True"
    return {
        "hardcoded_secret": re.compile(
            rf"({credential_words})\s*=\s*[\"'][^\"']{{6,}}[\"']",
            re.IGNORECASE,
        ),
        "shell_injection": re.compile(
            rf"os\.system\(|subprocess.*{injection_shell}",
            re.IGNORECASE,
        ),
        "dynamic_code_execution": re.compile(r"\b(?:eval|exec)\("),
        "pickle_loads": re.compile(r"pickle\.loads?\("),
        "sql_format": re.compile(
            r"execute\(f[\"']|\.format\(.*SELECT|\.format\(.*INSERT",
            re.IGNORECASE,
        ),
        "private_key_material": re.compile(
            rf"BEGIN (?:RSA |EC |OPENSSH |){private_marker}|{private_identifier}|{recovery_phrase}|mnemonic",
            re.IGNORECASE,
        ),
    }


def staged_diff() -> str:
    return subprocess.check_output(
        ["git", "diff", "--cached", "--unified=0"],
        text=True,
        errors="replace",
    )


def scan(diff_text: str) -> list[Finding]:
    patterns = build_patterns()
    findings: list[Finding] = []
    current_path = ""
    for line in diff_text.splitlines():
        if line.startswith("+++ b/"):
            current_path = line[6:]
            continue
        if current_path == "scripts/staged-security-scan.py":
            continue
        if not line.startswith("+") or line.startswith("+++"):
            continue
        for name, pattern in patterns.items():
            if pattern.search(line):
                findings.append(Finding(name, current_path, line[:240]))
    return findings


def main() -> int:
    findings = scan(staged_diff())
    if findings:
        print(f"staged security scan: {len(findings)} finding(s)")
        for finding in findings:
            print(f"{finding.name} {finding.path} :: {finding.line}")
        return 1
    print("staged security scan: 0 findings")
    return 0


if __name__ == "__main__":
    sys.exit(main())
