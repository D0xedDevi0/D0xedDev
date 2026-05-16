/**
 * Solidity code review helper.
 * Checks for common anti-patterns and returns actionable suggestions.
 */

export interface CodeReviewResult {
  issues: CodeIssue[];
  score: number; // 0–100, higher is better
  summary: string;
}

export interface CodeIssue {
  id: string;
  severity: "critical" | "high" | "medium" | "info";
  title: string;
  description: string;
  pattern: string;
  fix: string;
  line?: number;
}

/** Anti-pattern rules for Solidity code review */
const REVIEW_RULES: Array<{
  id: string;
  severity: CodeIssue["severity"];
  title: string;
  description: string;
  pattern: RegExp;
  fix: string;
}> = [
  {
    id: "tx-origin-auth",
    severity: "critical",
    title: "tx.origin used for authentication",
    description:
      "Using tx.origin for authentication allows phishing attacks. A malicious contract can call your contract on behalf of the victim.",
    pattern: /tx\.origin/g,
    fix: "Replace tx.origin with msg.sender for authentication checks.",
  },
  {
    id: "reentrancy-pattern",
    severity: "critical",
    title: "Potential reentrancy: external call before state update",
    description:
      "State is updated after an external call, which may allow reentrancy attacks.",
    pattern: /\.call\{[^}]*\}\([^)]*\)[^;]*;\s*\n[^;]*=[^;]*;/gm,
    fix: "Follow the Checks-Effects-Interactions pattern: update state before making external calls. Consider using OpenZeppelin's ReentrancyGuard.",
  },
  {
    id: "floating-pragma",
    severity: "medium",
    title: "Floating pragma version",
    description:
      "Using a floating pragma (^) means the contract can be compiled with newer versions that may have breaking changes.",
    pattern: /pragma solidity \^/g,
    fix: "Pin the Solidity version exactly (e.g., pragma solidity 0.8.26;) for production contracts.",
  },
  {
    id: "selfdestruct",
    severity: "high",
    title: "selfdestruct used",
    description:
      "selfdestruct is deprecated and has unexpected behavior in some EVM configurations. It forces ETH to an address and destroys contract bytecode.",
    pattern: /selfdestruct\s*\(/g,
    fix: "Avoid selfdestruct. Implement an emergency withdrawal pattern instead.",
  },
  {
    id: "unchecked-return",
    severity: "high",
    title: "Unchecked low-level call return value",
    description:
      "The return value of a low-level .call() is not checked. A failed call will silently do nothing.",
    pattern: /\.call\{[^}]*\}\([^)]*\)\s*;(?!\s*require)/g,
    fix: 'Always check the return value: (bool success,) = addr.call{...}(...); require(success, "Call failed");',
  },
  {
    id: "public-state-no-visibility",
    severity: "info",
    title: "Consider explicit visibility modifiers",
    description:
      "Functions without explicit visibility default to internal in Solidity 0.5+ but explicit is clearer.",
    pattern:
      /^\s*function\s+\w+\s*\([^)]*\)\s*(?!public|private|internal|external)/gm,
    fix: "Add explicit visibility modifiers (public, private, internal, external) to all functions.",
  },
];

/**
 * Reviews a Solidity code snippet for common anti-patterns.
 * @param code The Solidity source code to review.
 * @returns A CodeReviewResult with issues and a score.
 */
export function reviewSolidityCode(code: string): CodeReviewResult {
  const issues: CodeIssue[] = [];
  const lines = code.split("\n");

  for (const rule of REVIEW_RULES) {
    // Reset lastIndex before each test (global flag)
    rule.pattern.lastIndex = 0;

    if (rule.pattern.test(code)) {
      // Find approximate line numbers by testing each line
      const matchingLines: number[] = [];
      const singleLinePattern = new RegExp(
        rule.pattern.source.replace(/\n[^;]*;/g, "").replace(/\\n/g, ""),
        rule.pattern.flags.replace("g", "") + "g",
      );
      lines.forEach((line, i) => {
        singleLinePattern.lastIndex = 0;
        if (singleLinePattern.test(line)) {
          matchingLines.push(i + 1);
        }
      });

      issues.push({
        id: rule.id,
        severity: rule.severity,
        title: rule.title,
        description: rule.description,
        pattern: rule.pattern.source,
        fix: rule.fix,
        line: matchingLines[0],
      });
    }

    rule.pattern.lastIndex = 0;
  }

  // Score calculation
  const penalties: Record<CodeIssue["severity"], number> = {
    critical: 40,
    high: 20,
    medium: 10,
    info: 5,
  };
  const totalPenalty = issues.reduce(
    (acc, issue) => acc + penalties[issue.severity],
    0,
  );
  const score = Math.max(0, 100 - totalPenalty);

  const summary =
    issues.length === 0
      ? "No common anti-patterns detected. Great work! Consider a professional audit for production contracts."
      : `Found ${issues.length} issue(s). Address critical and high severity issues before deployment.`;

  return { issues, score, summary };
}
