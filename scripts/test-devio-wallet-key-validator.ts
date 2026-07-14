#!/usr/bin/env node

import assert from "node:assert/strict";
import { mkdtemp, writeFile, chmod, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  validateEncryptedWalletBackup,
  validateLegacyWalletFiles,
} from "./validate-devio-wallet-key.js";

async function main(): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "devio-wallet-validator-"));
  const encrypted = join(dir, "wallet.env.enc");
  const passphrase = join(dir, "wallet.key");
  await writeFile(encrypted, "Salted__test-ciphertext-payload");
  await writeFile(passphrase, "a".repeat(64));
  await chmod(encrypted, 0o600);
  await chmod(passphrase, 0o600);

  assert.deepEqual(
    await validateEncryptedWalletBackup({ encrypted, passphrase }),
    { encrypted: true, restricted: true, symlinkFree: true },
  );

  await chmod(encrypted, 0o644);
  await assert.rejects(
    validateEncryptedWalletBackup({ encrypted, passphrase }),
    /mode 0600/,
  );
  await chmod(encrypted, 0o600);

  const link = join(dir, "wallet-link.enc");
  await symlink(encrypted, link);
  await assert.rejects(
    validateEncryptedWalletBackup({ encrypted: link, passphrase }),
    /symlink/,
  );

  const legacy = join(dir, "legacy.env");
  await writeFile(legacy, "TRADING_WALLET_PRIVATE_KEY=[REDACTED_AFTER_ENCRYPTED_MIGRATION]\n");
  assert.deepEqual(await validateLegacyWalletFiles([legacy]), { plaintextKeys: 0 });
  await writeFile(legacy, `TRADING_WALLET_PRIVATE_KEY=${"a".repeat(64)}\n`);
  await assert.rejects(validateLegacyWalletFiles([legacy]), /plaintext wallet key/);

  console.log("DEVIO wallet key validator tests passed");
}

main().catch((error) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});
