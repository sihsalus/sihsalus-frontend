import type { FormikErrors } from 'formik';

import type { FormValues } from './patient-registration.types';

const fieldSelector = 'input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled)';
const focusableSelector = `${fieldSelector}, button:not(:disabled), a[href], [tabindex="0"]`;

const alternativeSelectors: Record<string, string> = {
  // The estimated age replaces the date picker on the page.
  birthdate: '[name="yearsEstimated"]',
  relationships: '[id="responsiblePerson"]',
};

/** Flattens Formik errors into form paths. Family links count as one: they are solved together. */
export function getErrorPaths(errors: unknown, path = ''): Array<string> {
  if (!errors) {
    return [];
  }

  if (path === 'relationships' || typeof errors !== 'object') {
    return path ? [path] : [];
  }

  return Object.entries(errors).flatMap(([key, error]) => getErrorPaths(error, path ? `${path}.${key}` : key));
}

function getControlSelector(path: string) {
  const attributeTypeUuid = /^attributes\.(.+)$/.exec(path)?.[1];

  return [
    `[name="${path}"]:not([type="hidden"])`,
    `[id="${path}"]`,
    `[data-field-path="${path}"]`,
    attributeTypeUuid ? `[name="person-attribute-${attributeTypeUuid}"]` : null,
    alternativeSelectors[path],
  ]
    .filter(Boolean)
    .join(', ');
}

/** Controls that show the given errors, without repeats and in the order they appear on the page. */
export function getPendingControls(errors: FormikErrors<FormValues>): Array<HTMLElement> {
  const controls = getErrorPaths(errors)
    .map((path) => document.querySelector<HTMLElement>(getControlSelector(path)))
    .filter((control): control is HTMLElement => !!control);

  return [...new Set(controls)].sort((first, second) =>
    first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
  );
}

export function getScrollBehavior(): ScrollBehavior {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ? 'auto' : 'smooth';
}

/** Takes the person to the first field that still needs an answer. Returns whether there was one on the page. */
export function focusFirstPendingField(errors: FormikErrors<FormValues>) {
  const [control] = getPendingControls(errors);
  if (!control) {
    return false;
  }

  // A whole section is solved from its first field with an error. Its first button may be the one that deletes a row.
  const firstField = control.matches('[data-registration-section]')
    ? (control.querySelector<HTMLElement>('[aria-invalid="true"]') ?? control.querySelector<HTMLElement>(fieldSelector))
    : null;
  const target = control.matches(focusableSelector)
    ? control
    : (firstField ?? control.querySelector<HTMLElement>(focusableSelector) ?? control);

  target.scrollIntoView?.({ behavior: getScrollBehavior(), block: 'center' });
  target.focus({ preventScroll: true });
  return true;
}
