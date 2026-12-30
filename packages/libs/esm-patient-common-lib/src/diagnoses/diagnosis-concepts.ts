import { openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';

export interface ConceptReferenceMapping {
  display?: string;
  conceptReferenceTerm?: {
    code?: string;
    conceptSource?: {
      display?: string;
      name?: string;
    };
    display?: string;
  };
}

/** A concept name as returned by the REST `names` representation. */
export interface CatalogConceptName {
  display?: string;
  name?: string;
  conceptNameType?: string | null;
  locale?: string;
}

/** What identifies a diagnosis of the CIE-10 catalog. */
export interface CatalogConcept {
  display: string;
  conceptMappings?: Array<ConceptReferenceMapping>;
  mappings?: Array<ConceptReferenceMapping>;
  names?: Array<CatalogConceptName>;
}

export interface DiagnosisConcept extends CatalogConcept {
  uuid: string;
}

export const cie10CodePattern = /^[A-Z][0-9][A-Z0-9.]{1,5}$/i;
export const cie10SourcePattern = /icd[-\s]?10|cie[-\s]?10/i;

export const conceptMappingsRepresentation =
  'conceptMappings:(conceptReferenceTerm:(conceptSource:(name,display),code))';
/** The MINSA CIE-10 catalog carries the code as the concept's SHORT name. */
export const conceptNamesRepresentation = 'names:(display,conceptNameType,locale)';

const diagnosisConceptRepresentation = `custom:(uuid,display,${conceptMappingsRepresentation},${conceptNamesRepresentation})`;

/**
 * The MINSA CIE-10 catalog loaded by content stores each code as the concept's
 * SHORT name (`C020` for "TUMOR MALIGNO DE LA CARA DORSAL DE LA LENGUA") and
 * ships no concept mappings at all. A SHORT name is a structured catalog field
 * maintained with the concept, not free display text, so it is accepted as
 * authority next to an explicit mapping.
 */
function getCatalogShortNameCode(concept: CatalogConcept): string | undefined {
  return (concept.names ?? [])
    .filter(({ conceptNameType }) => conceptNameType === 'SHORT')
    .map(({ display, name }) => (display ?? name ?? '').trim())
    .find((name) => cie10CodePattern.test(name));
}

/**
 * Returns a code backed by the catalog itself: an explicit CIE-10/ICD-10
 * concept mapping, or the catalog's SHORT name when it carries the code.
 * Display text is intentionally not treated as authority: a legacy display
 * can merely look like a CIE-10 code.
 */
export function getCie10MappedCode(concept: CatalogConcept): string | undefined {
  const mappings = concept.conceptMappings ?? concept.mappings ?? [];
  const mappedCode = mappings.find(({ conceptReferenceTerm }) => {
    const source =
      conceptReferenceTerm?.conceptSource?.name?.trim() || conceptReferenceTerm?.conceptSource?.display?.trim() || '';
    return cie10SourcePattern.test(source) && conceptReferenceTerm?.code?.trim();
  });
  const code = mappedCode?.conceptReferenceTerm?.code?.trim() || getCatalogShortNameCode(concept);

  return code?.toLocaleUpperCase('es-PE');
}

function isMostlyUpperCase(value: string) {
  const letters: Array<string> = value.match(/\p{L}/gu) ?? [];
  const upperCaseLetters = letters.filter((letter) => letter === letter.toLocaleUpperCase('es-PE'));
  return letters.length > 0 && upperCaseLetters.length / letters.length > 0.8;
}

/** The catalog has the names in capital letters, which are hard to read in a list. */
export function toReadableDiagnosisName(value: string) {
  const normalizedValue = value.trim().replace(/\s+/g, ' ');

  if (!isMostlyUpperCase(normalizedValue)) {
    return normalizedValue.replace(/\b[ivxlcdm]+\b/gi, (romanNumber) => romanNumber.toLocaleUpperCase('es-PE'));
  }

  return normalizedValue
    .toLocaleLowerCase('es-PE')
    .split(' ')
    .map((word, index) => {
      const normalizedWord = word.replace(/[^\p{L}]/gu, '');

      if (/^[ivxlcdm]+$/i.test(normalizedWord)) {
        return word.toLocaleUpperCase('es-PE');
      }

      return index === 0 ? word.replace(/^\p{L}/u, (letter) => letter.toLocaleUpperCase('es-PE')) : word;
    })
    .join(' ');
}

function getDiagnosisSearchPlan(searchTerm: string) {
  const trimmedSearchTerm = searchTerm.trim();
  if (!trimmedSearchTerm) {
    return { exactCode: undefined, searchTerms: [] };
  }

  const compactCode = trimmedSearchTerm.replace(/[.\s]/g, '').toLocaleUpperCase('es-PE');
  const isCie10Code = /^[A-Z0-9.\s]+$/i.test(trimmedSearchTerm) && /^[A-Z][0-9][A-Z0-9]{1,4}$/.test(compactCode);

  if (!isCie10Code) {
    return { exactCode: undefined, searchTerms: [trimmedSearchTerm] };
  }

  const dottedCode = compactCode.length > 3 ? `${compactCode.slice(0, 3)}.${compactCode.slice(3)}` : compactCode;

  return {
    exactCode: compactCode,
    searchTerms: [...new Set([compactCode, dottedCode])],
  };
}

function normalizeCie10Code(code?: string) {
  return code?.replace(/[.\s]/g, '').toLocaleUpperCase('es-PE');
}

/** Searches the catalog by name or by CIE-10 code. The diagnosis with that exact code goes first. */
export async function fetchDiagnosisConceptsByName(
  searchTerm: string,
  diagnosisConceptClass: string,
): Promise<Array<DiagnosisConcept>> {
  const { exactCode, searchTerms } = getDiagnosisSearchPlan(searchTerm);
  if (!searchTerms.length) {
    return [];
  }

  const responses = await Promise.all(
    searchTerms.map((term) => {
      const url = `${restBaseUrl}/concept?name=${encodeURIComponent(term)}&searchType=fuzzy&class=${encodeURIComponent(diagnosisConceptClass)}&v=${diagnosisConceptRepresentation}`;

      return openmrsFetch<{ results?: Array<DiagnosisConcept> }>(url).then(({ data }) => data?.results ?? []);
    }),
  );

  const uniqueConcepts = new Map<string, DiagnosisConcept>();
  responses.flat().forEach((concept) => {
    if (!uniqueConcepts.has(concept.uuid)) {
      uniqueConcepts.set(concept.uuid, concept);
    }
  });
  const concepts = [...uniqueConcepts.values()];

  if (!exactCode) {
    return concepts;
  }

  return concepts
    .map((concept, index) => ({
      concept,
      index,
      isExact: normalizeCie10Code(getCie10MappedCode(concept)) === exactCode,
    }))
    .sort((left, right) => Number(right.isExact) - Number(left.isExact) || left.index - right.index)
    .map(({ concept }) => concept);
}

/** Encounter diagnoses do not consistently include catalog mappings or SHORT names in their nested concept. */
export async function fetchDiagnosisConceptByUuid(conceptUuid: string): Promise<DiagnosisConcept> {
  const { data } = await openmrsFetch<DiagnosisConcept>(
    `${restBaseUrl}/concept/${encodeURIComponent(conceptUuid)}?v=${diagnosisConceptRepresentation}`,
    { cache: 'no-store', rejectOnAuthFailure: true },
  );
  if (!data || data.uuid !== conceptUuid) {
    throw new Error('The diagnosis catalog entry could not be verified.');
  }
  return data;
}
