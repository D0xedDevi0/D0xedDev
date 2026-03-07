# Security Policy

## Supported Versions

| Version | Supported |
|---------|-----------|
| main    | ✅        |

## Reporting a Vulnerability

If you discover a security vulnerability in D0xedDev, please report it responsibly:

1. **Do NOT** open a public GitHub issue
2. Use GitHub's **private vulnerability reporting**: go to the [Security tab](https://github.com/BasedNUKEM/D0XEDDEV/security/advisories/new) and click "Report a vulnerability"
3. Or email: security@d0xeddev.com

We will acknowledge receipt within 48 hours and aim to provide a fix within 7 days for critical issues.

## Security Measures

- All dependencies are monitored by [Dependabot](https://github.com/BasedNUKEM/D0XEDDEV/security/dependabot)
- CI pipeline includes `npm audit` checks on every push and PR
- Weekly scheduled security scans across all workspaces
- Environment variables are validated at startup (see `scripts/env-check.sh`)
- Private keys are never logged or returned in API responses
- Nginx rate limiting protects against DDoS at the network edge
- Express-level rate limiting with Redis support for multi-process deployments

## Disclosure Policy

- We follow responsible disclosure practices
- Security researchers who report valid vulnerabilities will be credited (with permission)
- We will coordinate disclosure timelines with reporters
