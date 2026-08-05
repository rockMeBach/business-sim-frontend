/**
 * Shared number/currency formatting.
 *
 * Before this existed, six components each carried their own local
 * `formatCurrency`/`fmt` helper and a dozen more inlined
 * `(n / 100000).toFixed(1)`, so the same rupee amount rendered as "₹4.5 L",
 * "₹4.50 L", "₹0.05 Cr" or "₹450000" depending on which screen you were on.
 * Everything monetary should go through `formatCurrency` here.
 *
 * Scale: lakhs by default, crores once the value reaches ₹1 Cr — anything
 * smaller than a lakh still reads in lakhs (₹0.42 L) so the unit never
 * changes mid-column in a table.
 */

const LAKH = 100_000;
const CRORE = 10_000_000;

/** Max 2 decimals, no trailing zeros, thousands-separated. */
export function formatNumber(value: number | null | undefined, decimals = 2): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return value.toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

/** Rupee amount as "₹12.34 L" / "₹1.23 Cr". Set `withSymbol` false to drop the ₹. */
export function formatCurrency(
  value: number | null | undefined,
  { withSymbol = true }: { withSymbol?: boolean } = {}
): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const symbol = withSymbol ? "₹" : "";
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";

  if (abs >= CRORE) return `${sign}${symbol}${(abs / CRORE).toFixed(2)} Cr`;
  return `${sign}${symbol}${(abs / LAKH).toFixed(2)} L`;
}

/** Compact form for chart axes/ticks, where space is tight (1 decimal). */
export function formatCurrencyShort(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= CRORE) return `${sign}₹${(abs / CRORE).toFixed(1)}Cr`;
  return `${sign}₹${(abs / LAKH).toFixed(1)}L`;
}

/**
 * Exact rupees, for per-unit prices where lakhs would be meaningless
 * (a ₹1,200/unit buying price is not "₹0.01 L").
 */
export function formatRupees(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `₹${formatNumber(value, 2)}`;
}

/** Percentage capped at 2 decimals, e.g. "12.35%". */
export function formatPercent(value: number | null | undefined, decimals = 2): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${formatNumber(value, decimals)}%`;
}

/** Multiplier, e.g. "×1.34". */
export function formatMultiplier(value: number | null | undefined, decimals = 2): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `×${formatNumber(value, decimals)}`;
}
