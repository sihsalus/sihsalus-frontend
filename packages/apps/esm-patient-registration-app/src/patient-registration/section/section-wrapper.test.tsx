import { useConfig, useFeatureFlag } from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';
import dayjs from 'dayjs';
import { Formik } from 'formik';

import { type RegistrationConfig } from '../../config-schema';
import { admissionInformantAttributeTypeUuid, impersonalInformantConceptUuids } from '../identity/identity-documents';
import { SectionWrapper } from './section-wrapper.component';

vi.mock('./section.component', () => ({
  Section: () => <div>Section content</div>,
}));

const mockUseConfig = vi.mocked(useConfig<RegistrationConfig>);
const mockUseFeatureFlag = vi.mocked(useFeatureFlag);
const responsibleRelationshipType = 'guardian-relationship/aIsToB';
const sectionDefinition = {
  id: 'responsiblePerson',
  name: 'Companion or responsible person',
  fields: [],
};

describe('SectionWrapper', () => {
  beforeEach(() => {
    mockUseConfig.mockReturnValue({
      relationshipOptions: {
        minorResponsibleRelationshipTypes: [responsibleRelationshipType],
      },
    } as RegistrationConfig);
  });

  it.each([
    [true, /and you can look up RENIEC/],
    [false, /already registered\.$/],
  ])('explains what the document is for (external lookups: %s)', (isEnabled, expectedText) => {
    mockUseFeatureFlag.mockReturnValue(isEnabled);
    render(
      <Formik initialValues={{ relationships: [] }} onSubmit={vi.fn()}>
        <SectionWrapper
          index={0}
          sectionDefinition={{ id: 'identityLookup', name: 'Identity validation', fields: [] }}
        />
      </Formik>,
    );

    expect(screen.getByRole('heading', { level: 3, name: '1. Identity validation' })).toBeInTheDocument();
    expect(screen.getByText(expectedText)).toBeInTheDocument();
  });

  it('does not report the missing responsible person before form submission', () => {
    render(
      <Formik
        initialValues={{ birthdate: dayjs().subtract(10, 'years').toDate(), relationships: [] }}
        onSubmit={vi.fn()}
      >
        <SectionWrapper index={2} sectionDefinition={sectionDefinition} />
      </Formik>,
    );

    const section = screen.getByText('Section content').closest('#responsiblePerson');
    expect(section).toBeInTheDocument();
    expect(section).not.toHaveAttribute('aria-invalid');
    expect(section).not.toHaveAttribute('data-requires-attention');
  });

  it('marks the responsible person section invalid after its validation error is touched', () => {
    render(
      <Formik
        initialErrors={{ relationships: 'responsibleRelationshipRequiredForMinor' }}
        initialTouched={{ relationships: true }}
        initialValues={{ birthdate: dayjs().subtract(10, 'years').toDate(), relationships: [] }}
        onSubmit={vi.fn()}
      >
        <SectionWrapper index={2} sectionDefinition={sectionDefinition} />
      </Formik>,
    );

    expect(screen.getByText('Section content').closest('[aria-invalid="true"]')).toBeInTheDocument();
  });

  it.each([
    ['nobody was registered', {}, true],
    ['nobody brought them', { [admissionInformantAttributeTypeUuid]: impersonalInformantConceptUuids.nobody }, false],
  ])('checks who comes with an unidentified adult when %s', (_case, informant, isInvalid) => {
    mockUseConfig.mockReturnValue({
      fieldConfigurations: { name: { unidentifiedPatientAttributeTypeUuid: 'unidentified-patient' } },
    } as RegistrationConfig);
    render(
      <Formik
        initialErrors={{ relationships: 'responsibleRequiredForUnidentifiedPatient' }}
        initialTouched={{ relationships: true }}
        initialValues={{
          attributes: { 'unidentified-patient': 'true', ...informant },
          birthdate: dayjs().subtract(40, 'years').toDate(),
          relationships: [],
        }}
        onSubmit={vi.fn()}
      >
        <SectionWrapper index={2} sectionDefinition={sectionDefinition} />
      </Formik>,
    );

    const section = screen.getByText('Section content').closest('#responsiblePerson');
    expect(section?.getAttribute('aria-invalid') ?? null).toBe(isInvalid ? 'true' : null);
  });

  it('does not highlight the section when an adult responsible person is registered', () => {
    render(
      <Formik
        initialValues={{
          birthdate: dayjs().subtract(10, 'years').toDate(),
          relationships: [
            {
              action: 'ADD',
              isCompanion: true,
              relatedPersonAge: 30,
              relatedPersonUuid: 'responsible-person-uuid',
              relationshipType: responsibleRelationshipType,
            },
          ],
        }}
        onSubmit={vi.fn()}
      >
        <SectionWrapper index={2} sectionDefinition={sectionDefinition} />
      </Formik>,
    );

    const section = screen.getByText('Section content').closest('[data-requires-attention]');
    expect(section).not.toBeInTheDocument();
  });
});
