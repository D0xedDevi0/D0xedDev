/**
 * Devio Wallet — CDP Server Wallet v2 on Base
 * Creates an EVM account for D0xedDev on Base Mainnet
 *
 * Required env vars:
 *   CDP_API_KEY_ID
 *   CDP_API_KEY_SECRET
 *   CDP_WALLET_SECRET
 */

import { CdpClient } from "@coinbase/cdp-sdk";
import dotenv from "dotenv";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { writeFileSync, existsSync, readFileSync } from "fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, "../.env") });

async function main() {
  const apiKeyId = process.env.CDP_API_KEY_ID;
  const apiKeySecret = process.env.CDP_API_KEY_SECRET;
  const walletSecret = process.env.CDP_WALLET_SECRET;

  if (!apiKeyId || !apiKeySecret) {
    console.error("❌ Missing CDP_API_KEY_ID or CDP_API_KEY_SECRET");
    process.exit(1);
  }

  if (!walletSecret) {
    console.error(
      "❌ Missing CDP_WALLET_SECRET — generate one at https://portal.cdp.coinbase.com/products/server-wallet/accounts",
    );
    process.exit(1);
  }

  const walletDataPath = resolve(__dirname, "wallet-data.json");

  // Check if we already have a wallet
  if (existsSync(walletDataPath)) {
    const data = JSON.parse(readFileSync(walletDataPath, "utf-8"));
    console.log(`📝 Existing wallet found: ${data.address}`);
    console.log(`🔗 https://basescan.org/address/${data.address}`);
    console.log(`\nTo create a NEW wallet, delete wallet-data.json first.`);
    return;
  }

  console.log("🚀 Initializing CDP Server Wallet v2...");

  const cdp = new CdpClient();

  try {
    // Create EVM account on Base
    const account = await cdp.evm.createAccount();

    console.log(`\n✅ Wallet created successfully!`);
    console.log(`📍 Address: ${account.address}`);
    console.log(
      `🔗 View on Basescan: https://basescan.org/address/${account.address}`,
    );

    // Save wallet data
    writeFileSync(
      walletDataPath,
      JSON.stringify(
        {
          address: account.address,
          network: "base",
          createdAt: new Date().toISOString(),
          note: "D0xedDev Agent Wallet — CDP Server Wallet v2",
        },
        null,
        2,
      ),
    );

    console.log(`\n💾 Wallet data saved to wallet-data.json`);
    console.log(`\n💡 Next steps:`);
    console.log(`   1. Fund with USDC on Base: ${account.address}`);
    console.log(`   2. Share address with Cody for initial funding`);
    console.log(`   3. Set up x402 payment endpoints`);
  } catch (error) {
    console.error("❌ Wallet creation failed:", error.message || error);
    if (String(error).includes("wallet_secret")) {
      console.error(
        "   → Generate a Wallet Secret at: https://portal.cdp.coinbase.com/products/server-wallet/accounts",
      );
    }
    process.exit(1);
  }
}

main().catch(console.error);
