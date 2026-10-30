export function formatTokenPrice(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || value < 0) return "—";
  if (value !== 0 && value < 0.000001) {
    return "$" + value.toLocaleString("en-US", { maximumSignificantDigits: 4, useGrouping: true });
  }
  return "$" + value.toLocaleString("en-US", {
    minimumFractionDigits: 6,
    maximumFractionDigits: 6,
  });
}
