/** The text without accents, capital letters nor repeated spaces, to compare what different people type. */
export function toSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Whether the text has every word of the search, in any order and with or without accents. */
export function matchesSearch(text: string, search: string): boolean {
  const searchedText = toSearchText(text);
  return toSearchText(search)
    .split(' ')
    .every((word) => searchedText.includes(word));
}
