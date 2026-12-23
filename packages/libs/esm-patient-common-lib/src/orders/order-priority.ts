const priorityMark = /\s*\|\|priorityUuid:([a-fA-F0-9-]+)\|\|/;
const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

/**
 * OpenMRS core only stores ROUTINE, STAT or ON_SCHEDULED_DATE, and several institutional priorities
 * share the same one. The priority chosen by the professional travels as a mark inside the order
 * instructions. The mark is never meant to be read, so split it before showing or printing them.
 */
export function splitOrderPriority(instructions?: string | null): { instructions: string; priorityUuid?: string } {
  return {
    instructions: (instructions ?? '').replace(new RegExp(priorityMark, 'g'), '').trim(),
    priorityUuid: instructions?.match(priorityMark)?.[1],
  };
}

/** Adds the mark of the chosen priority. Core urgencies need no mark and leave the instructions untouched. */
export function withOrderPriority(instructions?: string | null, priorityUuid?: string | null): string | undefined {
  if (!priorityUuid || !uuidPattern.test(priorityUuid)) {
    return instructions ?? undefined;
  }
  return `${splitOrderPriority(instructions).instructions} ||priorityUuid:${priorityUuid}||`.trim();
}
