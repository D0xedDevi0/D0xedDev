/**
 * Derive Private Key from Mnemonic and Save to .env
 */

import { Wallet } from "ethers";
import * as bip39 from "bip39";
import { writeFileSync, readFileSync } from "fs";
import { config } from "dotenv";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, "../.env") });

async function deriveAndSavePrivateKey() {
  const mnemonic = process.env.WALLET_SEED_PHRASE;
  const currentPrivateKey = process.env.WALLET_PRIVATE_KEY;

  if (currentPrivateKey) {
    console.log(
      "✅ WALLET_PRIVATE_KEY already exists in .env. Skipping derivation.",
    );
    return;
  }

  if (!mnemonic) {
    console.error("❌ WALLET_SEED_PHRASE not found in .env");
    process.exit(1);
  }

  console.log("🔐 Deriving private key from mnemonic...");
  try {
    // Validate mnemonic before use
    if (!bip39.validateMnemonic(mnemonic)) {
      console.error("❌ Invalid mnemonic phrase");
      process.exit(1);
    }

    const wallet = Wallet.fromPhrase(mnemonic);
    const privateKey = wallet.privateKey;
    const address = wallet.address;

    console.log(`✅ Private key derived.`);
    console.log(`   Address: ${address}`);

    // Append to .env file
    const envPath = resolve(__dirname, "../.env");
    const envContent = readFileSync(envPath, "utf-8");
    writeFileSync(envPath, envContent + `\nWALLET_PRIVATE_KEY=${privateKey}\n`);

    console.log("🔒 Private key saved to .env as WALLET_PRIVATE_KEY");
  } catch (error) {
    console.error("❌ Error deriving private key:", error.message);
    process.exit(1);
  }
}

deriveAndSavePrivateKey().catch(console.error);
