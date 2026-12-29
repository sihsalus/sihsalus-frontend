/** Without the blanks that a field or a file would keep, as the double one in the full name of whoever has no middle name. */
export const inOneLine = (text = '') => text.replace(/\s+/g, ' ').trim();
