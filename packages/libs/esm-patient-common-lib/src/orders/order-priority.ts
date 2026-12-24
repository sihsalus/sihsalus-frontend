const priorityMark = /\|\|priorityUuid:([a-fA-F0-9-]+)\|\|/;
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

/** Institutional priorities, from the most to the least urgent. */
export const orderPriorities = ['emergency', 'urgent', 'minorUrgency', 'routine', 'scheduled'] as const;
export type OrderPriority = (typeof orderPriorities)[number];

const prioritiesByCode: Record<string, OrderPriority> = {
  'e724bdb6-2c75-4b6f-a00c-d43f2c372974': 'emergency',
  'b96959db-2106-4ce7-b39b-6fcb2ca88cda': 'urgent',
  '427a595a-a5ee-4ba7-bcb7-2503248efb31': 'minorUrgency',
  'bf3a08c6-cbe6-4f00-8e06-5f5437790b85': 'routine',
  '65cf194e-05a7-4832-ba6d-9b7c9940a7c2': 'scheduled',
  stat: 'urgent',
  routine: 'routine',
  on_scheduled_date: 'scheduled',
};

/** The priority that the professional chose or, for an order without the mark, the one of OpenMRS. */
export function getOrderPriority(order: { instructions?: string | null; urgency?: string | null }): OrderPriority {
  const { priorityUuid } = splitOrderPriority(order.instructions);
  return (
    prioritiesByCode[priorityUuid?.toLowerCase() ?? ''] ??
    prioritiesByCode[order.urgency?.toLowerCase() ?? ''] ??
    'routine'
  );
}
