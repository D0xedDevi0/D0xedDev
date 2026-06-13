export type LiveSocialWriteApprovalScope = 'manual' | 'scheduled-routine-post';

export function isLiveWriteApproved(): boolean {
  return process.env.SOCIAL_LIVE_POSTING_APPROVED === 'APPROVE EXECUTION';
}

export function isAutonomousRoutinePostingApproved(): boolean {
  return process.env.SOCIAL_AUTONOMOUS_ROUTINE_POSTING === 'true';
}

export function isLiveSocialWriteApprovedForScope(
  scope: LiveSocialWriteApprovalScope = 'manual',
): boolean {
  if (isLiveWriteApproved()) return true;
  return scope === 'scheduled-routine-post' && isAutonomousRoutinePostingApproved();
}

export function assertLiveWriteApproved(
  action: string,
  scope: LiveSocialWriteApprovalScope = 'manual',
): void {
  if (isLiveSocialWriteApprovedForScope(scope)) return;
  throw new Error(
    scope === 'scheduled-routine-post'
      ? `Live social write is locked for ${action}. Required: SOCIAL_AUTONOMOUS_ROUTINE_POSTING=true for scheduled routine posts, or SOCIAL_LIVE_POSTING_APPROVED=APPROVE EXECUTION.`
      : `Live social write is locked for ${action}. Required: SOCIAL_LIVE_POSTING_APPROVED=APPROVE EXECUTION.`,
  );
}

export function assertLiveWriteApprovedUnlessDryRun(
  action: string,
  dryRun: boolean,
  scope: LiveSocialWriteApprovalScope = 'manual',
): void {
  if (dryRun) return;
  assertLiveWriteApproved(action, scope);
}
