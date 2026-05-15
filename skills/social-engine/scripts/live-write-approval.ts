export function isLiveWriteApproved(): boolean {
  return process.env.SOCIAL_LIVE_POSTING_APPROVED === 'APPROVE EXECUTION';
}

export function assertLiveWriteApproved(action: string): void {
  if (isLiveWriteApproved()) return;
  throw new Error(
    `Live social write is locked for ${action}. Required: SOCIAL_LIVE_POSTING_APPROVED=APPROVE EXECUTION.`,
  );
}

export function assertLiveWriteApprovedUnlessDryRun(
  action: string,
  dryRun: boolean,
): void {
  if (dryRun) return;
  assertLiveWriteApproved(action);
}
