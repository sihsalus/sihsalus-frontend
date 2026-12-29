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

/** Whether another record already has a name, however it was typed. */
export const isNameTaken = (records: Array<{ name: string; uuid: string }>, name: string, uuid?: string) =>
  records.some((record) => record.uuid !== uuid && toSearchText(record.name) === toSearchText(name));
