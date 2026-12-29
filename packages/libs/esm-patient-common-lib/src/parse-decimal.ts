/**
 * Reads a quantity or a price typed with a comma or a point before its decimals, with the size that the server keeps.
 * A text that can be read in two ways, such as "1,000", is not a number.
 */
export function parseDecimal(text: string): number | null {
  const typed = text.trim();
  return /^\d{1,8}([.,]\d{1,2})?$/.test(typed) ? Number(typed.replace(',', '.')) : null;
}
