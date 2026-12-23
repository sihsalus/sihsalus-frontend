export interface SearchableConcept {
  label: string;
  conceptUuid: string;
  synonyms: Array<string>;
  groupLabel?: string;
  matchedName?: string;
  /** How far into the matched name the last searched word is. A lower value means a closer match. */
  matchPosition?: number;
  approximateMatch?: boolean;
}

export interface OrderableConceptNode {
  uuid: string;
  display?: string;
  retired?: boolean;
  names?: Array<{ display?: string; name?: string; voided?: boolean }>;
  synonyms?: Array<string>;
  setMembers?: Array<OrderableConceptNode>;
}

/**
 * Everyday words and the way a catalog writes them. For example, professionals ask for a
 * "radiografía" while the MINSA procedure catalog names it "examen radiológico".
 */
export interface SearchEquivalence {
  terms: Array<string>;
  catalogTerms: Array<string>;
}

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
const connectingWords = new Set(['de', 'del', 'el', 'la', 'los', 'las', 'y', 'of', 'the']);
const tokens = (text: string) =>
  normalize(text)
    .split(/[\s,;()[\]]+/)
    .filter((word) => word && !connectingWords.has(word));

// One insertion/deletion/substitution or adjacent transposition, only in long
// alphabetic words. Never approximate short codes, numbers, or method markers.
function isSingleTypo(query: string, candidate: string): boolean {
  if (!/^[a-z]{6,}$/.test(query) || !/^[a-z]{6,}$/.test(candidate)) return false;
  if (Math.abs(query.length - candidate.length) > 1) return false;
  let index = 0;
  while (query[index] === candidate[index] && index < Math.min(query.length, candidate.length)) index++;
  if (query.length !== candidate.length) {
    return query.length > candidate.length
      ? query.slice(index + 1) === candidate.slice(index)
      : query.slice(index) === candidate.slice(index + 1);
  }
  return (
    query.slice(index + 1) === candidate.slice(index + 1) ||
    (query[index] === candidate[index + 1] &&
      query[index + 1] === candidate[index] &&
      query.slice(index + 2) === candidate.slice(index + 2))
  );
}

function matchesToken(query: string, candidate: string) {
  // Codes and qualifiers must not match inside other words (C in anticuerpos,
  // I in II, con in concentracion). Prefixes also keep directa != indirecta.
  const exactOnly = query.length <= 4 || /\d/.test(query) || /^[ivxlcdm]+$/.test(query);
  if (exactOnly) return query === candidate;
  return candidate.startsWith(query) || isPluralOf(query, candidate);
}

// A catalog names one mama or an ecografía renal; professionals also ask for mamas and renales.
function isPluralOf(query: string, candidate: string) {
  return (
    query.endsWith('s') && candidate.length >= 3 && query.startsWith(candidate) && query.length - candidate.length <= 2
  );
}

/** One searched word, or the phrases of the catalog that stand for it. */
type SearchRequirement = Array<Array<string>>;

function getRequirements(
  searchTerm: string,
  equivalences: Array<SearchEquivalence>,
  matches: (query: string, candidate: string) => boolean,
): Array<SearchRequirement> {
  const words = tokens(searchTerm);
  const phrases = equivalences
    .flatMap(({ terms, catalogTerms }) =>
      terms.map((term) => ({ words: tokens(term), alternatives: catalogTerms.map(tokens) })),
    )
    .filter((phrase) => phrase.words.length > 0)
    .sort((a, b) => b.words.length - a.words.length);
  const requirements: Array<SearchRequirement> = [];
  let index = 0;
  while (index < words.length) {
    const start = index;
    const phrase = phrases.find((candidate) =>
      candidate.words.every((word, offset) => start + offset < words.length && matches(words[start + offset], word)),
    );
    requirements.push(phrase?.alternatives ?? [[words[start]]]);
    index += phrase?.words.length ?? 1;
  }
  return requirements;
}

/** Position of the last word needed to satisfy every requirement, or -1 when one of them is missing. */
function getMatchPosition(
  name: string,
  requirements: Array<SearchRequirement>,
  matches: (query: string, candidate: string) => boolean,
): number {
  const candidate = tokens(name);
  let position = -1;
  for (const alternatives of requirements) {
    const found = alternatives.flatMap((phrase) => {
      const positions = phrase.map((word) => candidate.findIndex((term) => matches(word, term)));
      return positions.length > 0 && !positions.includes(-1) ? [Math.max(...positions)] : [];
    });
    if (found.length === 0) return -1;
    position = Math.max(position, Math.min(...found));
  }
  return position;
}

export function collectOrderableConcepts(
  concepts: Array<OrderableConceptNode>,
  aliases: Record<string, Array<string>> = {},
): Array<SearchableConcept> {
  const unique = new Map<string, SearchableConcept>();
  const visit = (concept: OrderableConceptNode, groupLabel?: string) => {
    if (concept.retired) return;
    if (concept.setMembers?.length) {
      concept.setMembers.forEach((member) => {
        visit(member, groupLabel ?? concept.display);
      });
      return;
    }
    const firstName = concept.names?.find((name) => !name.voided && (name.display || name.name));
    const label = concept.display || firstName?.display || firstName?.name;
    if (!label) return;
    const previous = unique.get(concept.uuid);
    const synonyms = [
      ...(previous?.synonyms ?? []),
      ...(concept.names?.filter((name) => !name.voided).map((name) => name.display ?? name.name ?? '') ?? []),
      ...(concept.synonyms ?? []),
      ...(aliases[concept.uuid] ?? []),
    ].filter((name) => name.trim());
    unique.set(concept.uuid, {
      label: previous?.label ?? label,
      conceptUuid: concept.uuid,
      synonyms: Array.from(new Set(synonyms)),
      groupLabel: previous?.groupLabel ?? groupLabel,
    });
  };
  concepts.forEach((concept) => {
    visit(concept);
  });
  return Array.from(unique.values()).sort(
    (a, b) => (a.groupLabel ?? '').localeCompare(b.groupLabel ?? '') || a.label.localeCompare(b.label),
  );
}

export function searchOrderableConcepts(
  concepts: Array<SearchableConcept>,
  searchTerm: string,
  equivalences: Array<SearchEquivalence> = [],
): Array<SearchableConcept> {
  if (!searchTerm.trim()) return concepts;
  const normalizedQuery = normalize(searchTerm);
  const findMatches = (approximate: boolean) => {
    const matches = (query: string, candidate: string) =>
      matchesToken(query, candidate) || (approximate && isSingleTypo(query, candidate));
    const requirements = getRequirements(searchTerm, equivalences, matches);
    return concepts.flatMap((concept) => {
      const names = [concept.label, ...concept.synonyms];
      const exactName = names.find((name) => normalize(name) === normalizedQuery);
      const match = exactName
        ? { matchedName: exactName, matchPosition: 0 }
        : names
            .map((name) => ({ matchedName: name, matchPosition: getMatchPosition(name, requirements, matches) }))
            .find(({ matchPosition }) => matchPosition >= 0);
      return match ? [{ ...concept, ...match, ...(approximate ? { approximateMatch: true } : {}) }] : [];
    });
  };
  const direct = findMatches(false).sort(
    (a, b) =>
      Number(normalize(b.matchedName) === normalizedQuery) - Number(normalize(a.matchedName) === normalizedQuery),
  );
  // Suggestions are a fallback, never silently mixed into catalog-name matches.
  return direct.length ? direct : findMatches(true);
}
