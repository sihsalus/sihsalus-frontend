/**
 * The comment of the priority of a patient in the queue. Its first line is the reason for the visit,
 * and the second one, if any, why the priority is less urgent than the suggested one.
 */

/** What the server keeps. The two texts fit in it, together with the words that go before the second one. */
const maxCommentLength = 255;
export const maxReasonLength = 140;
export const maxExplanationLength = 80;

export function getVisitReason(priorityComment?: string | null): string {
  return (priorityComment ?? '').split('\n')[0].trim();
}

export function toPriorityComment(reason: string, explanation = ''): string {
  return [reason.trim(), explanation.trim()].filter(Boolean).join('\n').slice(0, maxCommentLength);
}
