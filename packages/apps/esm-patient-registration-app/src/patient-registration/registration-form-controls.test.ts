import type { FormikErrors } from 'formik';

import type { FormValues } from './patient-registration.types';
import { focusFirstPendingField, getErrorPaths, getPendingControls } from './registration-form-controls';

const errors = {
  gender: 'genderRequired',
  birthdate: 'birthdayRequired',
  attributes: { 'insurance-uuid': 'fieldRequired', 'ethnicity-uuid': 'fieldRequired' },
  relationships: [{ relationshipType: 'fieldRequired', relatedPersonUuid: 'fieldRequired' }],
} as unknown as FormikErrors<FormValues>;

beforeEach(() => {
  document.body.innerHTML = `
    <input data-testid="age" name="yearsEstimated">
    <input data-testid="sex" type="radio" name="gender" value="male">
    <section data-testid="family" id="responsiblePerson"><button type="button">Add</button></section>
    <select data-testid="insurance" name="person-attribute-insurance-uuid"></select>
    <div data-testid="ethnicity" data-field-path="attributes.ethnicity-uuid"><input id="ethnicity"></div>
  `;
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('getErrorPaths', () => {
  it('counts the family links once, however many of their fields are missing', () => {
    expect(getErrorPaths(errors)).toEqual([
      'gender',
      'birthdate',
      'attributes.insurance-uuid',
      'attributes.ethnicity-uuid',
      'relationships',
    ]);
  });

  it('ignores the entries without an error', () => {
    expect(getErrorPaths({ gender: undefined, identifiers: { dni: undefined } })).toEqual([]);
  });
});

describe('getPendingControls', () => {
  it('finds each control the way its field renders it, in the order of the page', () => {
    expect(getPendingControls(errors).map(({ dataset }) => dataset.testid)).toEqual([
      'age',
      'sex',
      'family',
      'insurance',
      'ethnicity',
    ]);
  });
});

describe('focusFirstPendingField', () => {
  it('focuses the first control on the page', () => {
    expect(focusFirstPendingField(errors)).toBe(true);
    expect(document.querySelector('[name="yearsEstimated"]')).toHaveFocus();
  });

  it('focuses the control inside a field that has no name of its own', () => {
    focusFirstPendingField({ attributes: { 'ethnicity-uuid': 'fieldRequired' } } as FormikErrors<FormValues>);
    expect(document.getElementById('ethnicity')).toHaveFocus();
  });

  describe('in a section solved as a whole', () => {
    const relationshipErrors = { relationships: 'responsibleRequired' } as FormikErrors<FormValues>;

    it('focuses its first field instead of the button that deletes a row', () => {
      document.body.innerHTML = `
        <section id="responsiblePerson" data-registration-section>
          <button type="button">Delete</button><select id="link"></select><input id="search">
        </section>
      `;
      focusFirstPendingField(relationshipErrors);
      expect(document.getElementById('link')).toHaveFocus();
    });

    it('focuses the field with the error once it is marked', () => {
      document.body.innerHTML = `
        <section id="responsiblePerson" data-registration-section>
          <button type="button">Delete</button><select id="link"></select><input id="search" aria-invalid="true">
        </section>
      `;
      focusFirstPendingField(relationshipErrors);
      expect(document.getElementById('search')).toHaveFocus();
    });

    it('focuses the button when there is nothing else', () => {
      document.body.innerHTML = `
        <section id="responsiblePerson" data-registration-section><button type="button" id="add">Add</button></section>
      `;
      focusFirstPendingField(relationshipErrors);
      expect(document.getElementById('add')).toHaveFocus();
    });
  });

  it('tells when the error is not shown on the page', () => {
    expect(focusFirstPendingField({ telephoneNumber: 'fieldRequired' })).toBe(false);
  });
});
