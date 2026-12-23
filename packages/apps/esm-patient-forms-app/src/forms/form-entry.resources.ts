import { type HtmlFormEntryForm } from '@openmrs/esm-patient-common-lib';

import { type Form } from '../types';

const formEngineResourceName = 'formEngine';
const htmlformentryFormEngine = 'htmlformentry';
const uiStyleResourceName = 'uiStyle';
const uiStyleSimple = 'simple';

/** Drops the internal code or paper-page prefix, e.g. "CRED-001-" or "(Página 11 y 12) ". */
export function getFormTitle(form: Pick<Form, 'display' | 'name'>): string | undefined {
  const name = form.display ?? form.name;
  return (
    name
      ?.replace(/^\(?Página\s*\(?[\d\s,y]+\)\s*/, '')
      .replace(/^[A-Z]+(?:-[A-Z]+)?-\d+(?:\.\d+)*-\s*/, '')
      .trim() || name
  );
}

export function toHtmlForm(form: Form, htmlFormEntryForms: Array<HtmlFormEntryForm>): HtmlFormEntryForm | null {
  const isHtmlForm =
    htmlFormEntryForms?.some((hfeForm) => hfeForm.formUuid === form.uuid) ||
    form.resources?.some(
      (resource) => resource.name === formEngineResourceName && resource.valueReference === htmlformentryFormEngine,
    );

  if (!isHtmlForm) {
    return null;
  }

  const hfeForm = htmlFormEntryForms?.find((entry) => entry.formUuid === form.uuid);
  const simple = form.resources?.some((resource) => {
    return resource.name === uiStyleResourceName && resource.valueReference === uiStyleSimple;
  });

  return {
    formUuid: form.uuid,
    formName: hfeForm?.formName ?? form.display ?? form.name,
    formUiResource: hfeForm?.formUiResource,
    formUiPage: hfeForm?.formUiPage ?? (simple ? 'enterHtmlFormWithSimpleUi' : 'enterHtmlFormWithStandardUi'),
    formEditUiPage: hfeForm?.formEditUiPage ?? (simple ? 'editHtmlFormWithSimpleUi' : 'editHtmlFormWithStandardUi'),
  };
}
