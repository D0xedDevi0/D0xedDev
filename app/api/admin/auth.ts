import { NextRequest, NextResponse } from "next/server";
import { getAddress, verifyMessage } from "ethers";

export type AdminAuthResult =
  | {
      ok: true;
      wallet: string;
      actor: string;
      timestamp: number;
      pathname: string;
    }
  | { ok: false; status: number; message: string };

function normalizeAdminWallet(address: string): string | null {
  try {
    return getAddress(address.trim()).toLowerCase();
  } catch {
    return null;
  }
}

export function parseAdminWallets(): Set<string> {
  const candidates = [
    ...(process.env.TRUSTED_ADMIN_WALLETS ?? "").split(","),
    process.env.TRUSTED_ADMIN_WALLET ?? "",
    process.env.ADMIN_WALLET ?? "",
  ];
  return new Set(
    candidates
      .map(normalizeAdminWallet)
      .filter((address): address is string => Boolean(address)),
  );
}

export const ADMIN_WALLETS = parseAdminWallets();

export function getAdminSignatureMessage(pathname: string, timestamp: number) {
  return `devio:admin:${pathname}:${timestamp}`;
}

export function verifyAdminRequest(req: NextRequest): AdminAuthResult {
  if (ADMIN_WALLETS.size === 0) {
    return {
      ok: false,
      status: 503,
      message:
        "No trusted admin wallet configured. Set TRUSTED_ADMIN_WALLETS, TRUSTED_ADMIN_WALLET, or ADMIN_WALLET.",
    };
  }

  const { searchParams, pathname } = new URL(req.url);
  const signature = searchParams.get("sig");
  const timestampRaw = searchParams.get("ts");

  if (!signature) {
    return {
      ok: false,
      status: 401,
      message: '"sig" query param is required.',
    };
  }
  if (timestampRaw === null) {
    return { ok: false, status: 401, message: '"ts" query param is required.' };
  }
  const timestamp = Number(timestampRaw);
  if (
    !Number.isFinite(timestamp) ||
    !Number.isInteger(timestamp) ||
    timestamp <= 0
  ) {
    return {
      ok: false,
      status: 401,
      message: '"ts" must be a positive integer Unix timestamp (seconds).',
    };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - timestamp) > 300) {
    return {
      ok: false,
      status: 401,
      message: "Timestamp out of allowed window (±5 min).",
    };
  }

  try {
    const recovered = verifyMessage(
      getAdminSignatureMessage(pathname, timestamp),
      signature,
    ).toLowerCase();

    if (!ADMIN_WALLETS.has(recovered)) {
      return {
        ok: false,
        status: 403,
        message: "Signature does not match admin wallet.",
      };
    }

    return {
      ok: true,
      wallet: recovered,
      actor: recovered,
      timestamp,
      pathname,
    };
  } catch {
    return { ok: false, status: 401, message: "Invalid signature." };
  }
}

export function adminAuthErrorResponse(
  auth: Extract<AdminAuthResult, { ok: false }>,
) {
  return NextResponse.json(
    { status: "error", message: auth.message },
    { status: auth.status },
  );
}
