import { type BaseOpenmrsObject } from '../BaseOpenmrsObject';
import { type Concept } from './Concept';

export interface ConceptName extends BaseOpenmrsObject {
  conceptNameId: number;
  concept: Concept;
  conceptNameType?: string | null;
  locale?: string;
  name: string;
  localePreferred: boolean;
  short: boolean;
  preferred: boolean;
  indexTerm: boolean;
  synonym: boolean;
  fullySpecifiedName: boolean;
}
