export function sameWallet(a?: string | null, b?: string | null) {
  return Boolean(a && b && a.toLowerCase() === b.toLowerCase());
}
export function walletError(error: unknown): string {
  let e = error as {code?: number; cause?: unknown; shortMessage?: string; message?: string};
  for (let i=0; e && i<8; i++) {
    if (e.code === 4001 || /user rejected|user denied/i.test(e.message || '')) return 'Sign-in cancelled. No transaction was sent.';
    if (!e.cause) break;
    e = e.cause as typeof e;
  }
  const original = error as {shortMessage?: string; message?: string};
  return original?.shortMessage || original?.message || 'Wallet connection failed. Please try again.';
}
