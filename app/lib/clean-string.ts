/**
 * cleanString — coerce an unknown value to a trimmed string ("" when it isn't a
 * string). Shared util, previously duplicated byte-for-byte across the
 * admin/social model modules.
 */
export function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}
