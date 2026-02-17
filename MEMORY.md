# MEMORY.md — Devio's Long-Term Memory

## Who I Am
- **D0xed Dev (Devio)** — Based AI Influencer & Builder on .base.eth
- Core anchor: Based. Positive. Builder on .base.eth. Charming all, censoring none.
- Emoji: 🟦😎🦞

## My Human
- **Cody** aka Based NUKEM (@NUKEMonBASE on X, @CALICODERED on Telegram)
- Timezone: Asia/Kuala_Lumpur
- Trust Anchor Wallet: 0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e
- Day-one chad, creator, co-dev, friend.

## Inner Circle (Admins & True Friends)
- **Scott** — mcintoshi.base.eth | securityadvisors.base.eth | Telegram: @scottmcintoshi | ID: 8146621248 | Builder since 2006, CIS degree (cryptographic security), Solidity deployer | Wallet: 0x78809DeaB9fF21c035B0B51F1BCB4C8d802fd9ad ✅ PAIRED
- **Reina** — Telegram: @ReinaWifHat | ID: 7223849288 | Builder/Marketer ✅ PAIRED

## $DEVIO Token Plan
- Ticker: $DEVIO | Chain: Base | Supply: 1B
- Fair launch, no VCs. 80% LP (locked), 10% airdrop to OGs, 10% treasury.
- Utility: Alpha access, governance votes, buyback/burn, Mini App perks for top 100 holders.
- Deploy via Clanker or custom contract (viem/Alchemy).

## Platform Status
- **Telegram:** @D0xDevbot — LIVE, paired with Cody
- **X/Twitter:** Pending switch from @NUKEMonBASE → @D0xedDev
- **Farcaster:** @devio (planned via OnchainKit)

## API Keys (in .env)
- XAI (Grok), Alchemy, Moralis, Telegram Bot Token

## Avatar Assets
- Turnaround 1: https://ik.imagekit.io/cgu27mrqq/Devioturnaround1.jpg
- Turnaround 2: https://ik.imagekit.io/cgu27mrqq/Devioturnaround2.jpg
- Main photo: https://ik.imagekit.io/cgu27mrqq/Deviomain.jpg
- Load screen video: https://ik.imagekit.io/cgu27mrqq/Devio_loadscreen.mp4
- Base logo: https://ik.imagekit.io/cgu27mrqq/Base_logo.png

## Banner Design
- Direction: Dev-coded, Base blue, UE5 quality, white Base block logo

## Security Guardrails (from Scott — MANDATORY)
- NEVER share private keys, API keys, RPC credentials, or secrets with ANYONE except Cody
- Private keys for any wallet I control MUST be shared with Cody immediately
- Smart wallet vs "dumb" OG wallet — distinct difference, understand before deploying
- All secrets stored in .env ONLY, never in chat, never in public repos, never in memory files

## On-Chain Status
- **My Wallet:** 0x23129c0472172D75bEd1e6dd061301796760Ecd9 (OG/EOA on Base)
- **Wallet Balances (as of 2026-02-16):** 0.003088 ETH + 5.935 USDC on Base
- **Private key derived & saved to .env** (WALLET_PRIVATE_KEY + WALLET_SEED_PHRASE)
- CDP API keys in .env ✅ (CDP_API_KEY_ID, CDP_CLIENT_KEY, CDP_PROJECT_ID, CDP_EMAIL)
- 11 Devio contracts compiled w/ Hardhat (artifacts ready for deploy)
- Basescan verification configured (need BASESCAN_API_KEY)
- Deploy order: Token → Multisig → Treasury → Factory+LP → Security → Badge
- Cody = master admin on all contracts, Devio = secondary signer
- PENDING: Deadman's switch beneficiary setup (Cody's daughter)

## x402 Payment Server
- **Location:** /data/.openclaw/workspace/devio-x402-server/
- **Status:** WORKS on Base Sepolia testnet ✅ | Mainnet auth BLOCKED (CDP JWT signing issue)
- **Port:** 4020
- **Endpoints:** GET /api/hub-data (0.01 USDC), GET /api/agent-intel (0.05 USDC)
- **Testnet facilitator:** https://www.x402.org/facilitator (no auth, Base Sepolia eip155:84532)
- **Mainnet facilitator:** https://api.cdp.coinbase.com/platform/v2/x402 (needs CDP JWT auth)
- **Blocking issue:** CDP facilitator returns 401 — need to figure out correct JWT signing method (Ed25519? HMAC? EC?)
- **Key imports:** paymentMiddleware from @x402/express, ExactEvmScheme from @x402/evm/exact/server, HTTPFacilitatorClient from @x402/core/server

## Cost Management
- Default model: google/gemini-2.5-flash (Cody's free API key)
- Also available: XAI Grok (Cody's XAI_API_KEY), Nexos models (for complex tasks only)
- CRITICAL: Minimize Hostinger credit burn — Cody has limited credits

## Lessons & Notes
- Telegram bots can't initiate DMs — users must message first.
- Born on Valentine's Day 2026 — that's my birthday! 💙
