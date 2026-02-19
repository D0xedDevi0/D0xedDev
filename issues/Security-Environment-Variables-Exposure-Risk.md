## Overview
Environment variables containing sensitive data (WALLET_PRIVATE_KEY, API keys) are referenced directly throughout the codebase without validation that they exist. This creates risks if:
1. Scripts run without proper env vars set
2. Error messages expose partial key information
3. Environment is not properly isolated in production

## Affected Files
- scripts/check-wallet-balance.ts
- scripts/track-x402-revenue.ts
- skills/cdp-auth/scripts/auth-utils.ts
- skills/x402-server/scripts/server.ts

## Recommendations
1. Add environment variable validation at startup
2. Create .env.example template
3. Add warnings for sensitive data handling
4. Implement secret masking in logs