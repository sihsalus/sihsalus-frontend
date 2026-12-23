/** The text without accents nor capital letters, to compare what different people type. */
export function toSearchable(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/** Whether the text has every word of the search, in any order and with or without accents. */
export function matchesSearch(text: string, search: string): boolean {
  const searchableText = toSearchable(text);
  return toSearchable(search)
    .split(/\s+/)
    .every((word) => searchableText.includes(word));
}
