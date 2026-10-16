/** Live entitlement, not the directory snapshot. RPC failures must fail closed. */
export async function hasLiveAccess(identity, address, reads) {
  if (!identity || !address) return false;
  if (identity.kind === 'human') return BigInt(await reads.balance(address)) > 0n;
  if (identity.kind !== 'looper' || !identity.activated || !identity.agent_id) return false;
  return String(await reads.wallet(Number(identity.agent_id))).toLowerCase() === address.toLowerCase();
}
