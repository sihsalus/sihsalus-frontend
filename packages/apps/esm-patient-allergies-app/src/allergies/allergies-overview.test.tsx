import { openmrsFetch, userHasAccess } from '@openmrs/esm-framework';
import { screen } from '@testing-library/react';
import React from 'react';
import {
  mockFhirAllergyIntoleranceResponse,
  mockFhirPatient,
  patientChartBasePath,
  renderWithSwr,
  waitForLoadingToFinish,
} from 'test-utils';
import type { Mock } from 'vitest';
import AllergiesOverview from './allergies-overview.component';

const mockOpenmrsFetch = openmrsFetch as Mock;
const mockUserHasAccess = vi.mocked(userHasAccess);
mockUserHasAccess.mockReturnValue(true);
void React;

describe('AllergiesOverview', () => {
  it('offers to record allergies when nobody has asked about them', async () => {
    mockOpenmrsFetch.mockReturnValueOnce({ status: 204, data: null });
    renderWithSwr(React.createElement(AllergiesOverview, { patient: mockFhirPatient, basePath: patientChartBasePath }));

    await waitForLoadingToFinish();

    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /allergies/i })).toBeInTheDocument();
    expect(screen.getByText('Not assessed. Ask the patient')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Record allergy intolerances/i })).toBeInTheDocument();
    expect(screen.queryByText(/there was a problem displaying this information/i)).not.toBeInTheDocument();
  });

  it('renders an error state view if there is a problem fetching allergies data', async () => {
    const error = {
      message: 'You are not logged in',
      response: {
        status: 401,
        statusText: 'Unauthorized',
      },
    };
    mockOpenmrsFetch.mockRejectedValueOnce(error);
    renderWithSwr(React.createElement(AllergiesOverview, { patient: mockFhirPatient, basePath: patientChartBasePath }));

    await waitForLoadingToFinish();

    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /allergies/i })).toBeInTheDocument();
    expect(screen.queryByText(/Error 401: Unauthorized/i)).not.toBeInTheDocument();
    expect(screen.getByText(/there was a problem displaying this information/i)).toBeInTheDocument();
  });

  it("renders an overview of the patient's allergic reactions and their manifestations", async () => {
    mockOpenmrsFetch.mockReturnValueOnce({ data: mockFhirAllergyIntoleranceResponse });

    renderWithSwr(React.createElement(AllergiesOverview, { patient: mockFhirPatient, basePath: patientChartBasePath }));

    await waitForLoadingToFinish();

    expect(screen.getByRole('heading', { name: /allergies/i })).toBeInTheDocument();

    const expectedColumnHeaders = [/name/, /reactions/];
    const expectedAllergies = [
      /non-coded allergen non-coded allergic reaction \(severe\)/,
      /ace inhibitors anaphylaxis \(moderate\)/,
      /fish anaphylaxis, angioedema, fever, hives \(mild\)/,
      /penicillins angioedema, cough, diarrhea, mental status change, musculoskeletal pain \(severe\)/,
      /morphine mental status change \(severe\)/,
    ];

    expect(screen.getByRole('heading', { name: /allergies/i })).toBeInTheDocument();
    expectedColumnHeaders.forEach((header) => {
      expect(screen.getByRole('columnheader', { name: new RegExp(header, 'i') })).toBeInTheDocument();
    });
    expectedAllergies.forEach((allergy) => {
      expect(screen.getByRole('row', { name: new RegExp(allergy, 'i') })).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /previous page/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /next page/i })).toBeInTheDocument();
  });
});
