import { formatDate, formatDatetime, parseDate } from '@openmrs/esm-framework';

export interface AnsweredObservation {
  concept?: { display?: string } | null;
  /** The text of the server: "Question: answer". */
  display?: string | null;
  value?: unknown;
}

const serverDateTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const plainDate = /^\d{4}-\d{2}-\d{2}$/;

/** The question of a recorded observation, without its answer. */
export function getObservationQuestion({ concept, display }: AnsweredObservation): string {
  return concept?.display ?? display?.split(':')[0] ?? '';
}

function getAnswerInDisplay({ concept, display }: AnsweredObservation): string {
  if (!display) return '';

  // The name of a question may have a colon of its own: "F (Frecuencia): Número de contracciones".
  const question = concept?.display ? `${concept.display}:` : undefined;
  if (question && display.startsWith(question)) return display.slice(question.length).trim();

  const colonIndex = display.indexOf(':');
  return colonIndex === -1 ? '' : display.slice(colonIndex + 1).trim();
}

/**
 * The answer of a recorded observation, as a person has to read it.
 *
 * The server writes dates and times inside `display` in its own time zone, which
 * is not the one of the hospital, so they are taken from `value`. Ask the server
 * for `value` and for the `display` of the concept together with `display`.
 */
export function getObservationAnswer(observation: AnsweredObservation): string {
  const { value } = observation;
  const answer = getAnswerInDisplay(observation);

  // A day without time is the same day everywhere: moving it to another time zone would change it.
  if (typeof value === 'string' && plainDate.test(answer)) {
    return formatDate(parseDate(answer), { noToday: true, time: false });
  }

  return typeof value === 'string' && serverDateTime.test(value) && value !== answer
    ? formatDatetime(parseDate(value), { noToday: true })
    : answer;
}
