/**
 * clamp — bound a number to the inclusive [min, max] range. Shared util,
 * previously duplicated inline in a couple of modules.
 */
export function clamp(value: number, min: number, max: number): number {
  const lower = Math.min(min, max);
  const upper = Math.max(min, max);
  return Math.min(upper, Math.max(lower, value));
}
