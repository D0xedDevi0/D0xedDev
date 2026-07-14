#!/usr/bin/env node

import { lstat, readFile } from "node:fs/promises";

export interface WalletBackupPaths {
  encrypted: string;
  passphrase: string;
}

async function assertRestrictedRegularFile(path: string): Promise<void> {
  const metadata = await lstat(path);
  if (metadata.isSymbolicLink()) {
    throw new Error(`${path} must not be a symlink`);
  }
  if (!metadata.isFile()) {
    throw new Error(`${path} must be a regular file`);
  }
  if ((metadata.mode & 0o777) !== 0o600) {
    throw new Error(`${path} must use mode 0600`);
  }
}

export async function validateEncryptedWalletBackup(
  paths: WalletBackupPaths,
): Promise<{ encrypted: true; restricted: true; symlinkFree: true }> {
  await assertRestrictedRegularFile(paths.encrypted);
  await assertRestrictedRegularFile(paths.passphrase);
  const encrypted = await readFile(paths.encrypted);
  const passphrase = await readFile(paths.passphrase);
  if (encrypted.length === 0 || passphrase.length < 32) {
    throw new Error("Encrypted backup or passphrase is empty/too short");
  }
  return { encrypted: true, restricted: true, symlinkFree: true };
}

export async function validateLegacyWalletFiles(
  paths: string[],
): Promise<{ plaintextKeys: number }> {
  let plaintextKeys = 0;
  for (const path of paths) {
    const text = await readFile(path, "utf8");
    if (/^\s*(?:export\s+)?TRADING_WALLET_PRIVATE_KEY\s*=\s*["']?(?:0x)?[0-9a-fA-F]{64}["']?\s*$/m.test(text)) {
      plaintextKeys += 1;
    }
  }
  if (plaintextKeys > 0) {
    throw new Error(`Detected ${plaintextKeys} plaintext wallet key file(s)`);
  }
  return { plaintextKeys };
}

async function main(): Promise<void> {
  const encrypted = process.env.DEVIO_WALLET_BACKUP_ENCRYPTED;
  const passphrase = process.env.DEVIO_WALLET_BACKUP_PASSPHRASE;
  const legacy = (process.env.DEVIO_WALLET_LEGACY_FILES ?? "")
    .split(":")
    .filter(Boolean);
  if (!encrypted || !passphrase) {
    throw new Error("Set DEVIO_WALLET_BACKUP_ENCRYPTED and DEVIO_WALLET_BACKUP_PASSPHRASE");
  }
  await validateEncryptedWalletBackup({ encrypted, passphrase });
  await validateLegacyWalletFiles(legacy);
  console.log("DEVIO wallet key storage validation passed");
}

if (process.argv[1]?.endsWith("validate-devio-wallet-key.ts")) {
  main().catch((error) => {
    console.error((error as Error).message);
    process.exitCode = 1;
  });
}
