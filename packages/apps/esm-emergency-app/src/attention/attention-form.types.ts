import type { Destination, ExitCondition, NoteDiagnosis, NoteText } from './attention-note';

export interface AttentionFormValues {
  condition: ExitCondition | '';
  destination: Destination | '';
  diagnoses: Array<NoteDiagnosis>;
  isLeaving: boolean;
  texts: Record<NoteText, string>;
}
