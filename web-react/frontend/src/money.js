// Cents → "1,234.56". Blood formats its own numbers (split.format_money); this is for the React
// parts, which get raw cents in the summary JSON.
export const money = (cents) =>
  (Math.abs(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
