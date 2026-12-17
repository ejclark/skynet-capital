/** Dollars and cents with thousands separators — `$1,234.50`. The wording price and P/L lines use. */
export const usdCents = (n: number): string =>
  `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
