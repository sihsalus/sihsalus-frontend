import { openmrsFetch, restBaseUrl, showSnackbar, userHasAccess } from '@openmrs/esm-framework';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import {
  mockAllergyResult,
  mockFhirAllergyIntoleranceResponse,
  mockFhirPatient,
  renderWithSwr,
  waitForLoadingToFinish,
} from 'test-utils';
import type { Mock } from 'vitest';
import AllergiesDetailedSummary from './allergies-detailed-summary.component';

const mockOpenmrsFetch = openmrsFetch as Mock;
const mockUserHasAccess = vi.mocked(userHasAccess);
void React;

describe('AllergiesDetailedSummary', () => {
  beforeEach(() => {
    mockOpenmrsFetch.mockReset();
    mockUserHasAccess.mockReturnValue(true);
  });

  it('asks about allergies while they are not assessed and records that none is known', async () => {
    const user = userEvent.setup();
    let status = 'unknown';
    mockOpenmrsFetch.mockImplementation(async (_url: string, options?: { method?: string }) => {
      if (options?.method === 'PUT') {
        status = 'noneKnown';
        return { status: 204, data: null };
      }
      return status === 'unknown' ? { status: 204, data: null } : { data: { results: [], totalCount: 0 } };
    });
    renderWithSwr(React.createElement(AllergiesDetailedSummary, { patient: mockFhirPatient }));
    await waitForLoadingToFinish();

    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /allergies/i })).toBeInTheDocument();
    expect(screen.getByText('Not assessed. Ask the patient')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Record allergy intolerances/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Confirm no known allergies' }));

    expect(await screen.findByText('No known allergies')).toBeInTheDocument();
    expect(mockOpenmrsFetch).toHaveBeenCalledWith(
      `${restBaseUrl}/patient/${mockFhirPatient.id}/allergy`,
      expect.objectContaining({ method: 'PUT', body: {} }),
    );
    expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'success' }));
    expect(screen.queryByRole('button', { name: 'Confirm no known allergies' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Record allergy intolerances/i })).toBeInTheDocument();
  });

  it('keeps the allergies as not assessed when the answer is not saved', async () => {
    const user = userEvent.setup();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockOpenmrsFetch.mockImplementation(async (_url: string, options?: { method?: string }) => {
      if (options?.method === 'PUT') {
        throw new Error('Synthetic failure');
      }
      return { status: 204, data: null };
    });
    renderWithSwr(React.createElement(AllergiesDetailedSummary, { patient: mockFhirPatient }));
    await waitForLoadingToFinish();

    await user.click(screen.getByRole('button', { name: 'Confirm no known allergies' }));

    await waitFor(() => expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'error' })));
    expect(screen.getByText('Not assessed. Ask the patient')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm no known allergies' })).toBeEnabled();
  });

  it('does not offer to record anything without the privilege', async () => {
    mockUserHasAccess.mockReturnValue(false);
    mockOpenmrsFetch.mockResolvedValue({ status: 204, data: null });
    renderWithSwr(React.createElement(AllergiesDetailedSummary, { patient: mockFhirPatient }));

    expect(await screen.findByText('Not assessed. Ask the patient')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('renders an error state view if there was a problem fetching allergies data', async () => {
    const error = {
      message: 'You are not logged in',
      response: {
        status: 401,
        statusText: 'Unauthorized',
      },
    };
    mockOpenmrsFetch.mockRejectedValueOnce(error);
    renderWithSwr(React.createElement(AllergiesDetailedSummary, { patient: mockFhirPatient }));
    await waitForLoadingToFinish();

    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /allergies/i })).toBeInTheDocument();
    expect(screen.queryByText(/Error 401: Unauthorized/i)).not.toBeInTheDocument();
    expect(screen.getByText(/there was a problem displaying this information/i)).toBeInTheDocument();
  });

  it("renders a detailed summary of the patient's allergic reactions and their manifestations", async () => {
    mockOpenmrsFetch.mockReturnValueOnce({ data: mockFhirAllergyIntoleranceResponse });
    renderWithSwr(React.createElement(AllergiesDetailedSummary, { patient: mockFhirPatient }));
    await waitForLoadingToFinish();

    expect(screen.getByRole('heading', { name: /allergies/i })).toBeInTheDocument();

    const expectedColumnHeaders = [/allergen/i, /severity/i, /reaction/i, /comments/i];
    const expectedAllergies = [
      /ace inhibitors moderate anaphylaxis/i,
      /fish mild anaphylaxis, angioedema, fever, hives some comments/i,
      /penicillins severe angioedema, cough, diarrhea, mental status change, musculoskeletal pain patient allergies have been noted down/i,
      /morphine severe mental status change comments/i,
      /aspirin severe mental status change comments/i,
    ];

    expectedColumnHeaders.forEach((header) => {
      expect(screen.getByRole('columnheader', { name: new RegExp(header) })).toBeInTheDocument();
    });

    expectedAllergies.forEach((allergy) => {
      expect(screen.getByRole('row', { name: new RegExp(allergy) })).toBeInTheDocument();
    });
  });

  it('renders severity from the REST allergy payload', async () => {
    mockOpenmrsFetch.mockReturnValueOnce({ data: { results: [mockAllergyResult] } });
    renderWithSwr(React.createElement(AllergiesDetailedSummary, { patient: mockFhirPatient }));
    await waitForLoadingToFinish();

    expect(screen.getByRole('row', { name: /ace inhibitors mild cough/i })).toBeInTheDocument();
  });

  it("renders non-coded allergen name and non-coded allergic reaction name in the detailed summary of the patient's allergies", async () => {
    mockOpenmrsFetch.mockReturnValueOnce({ data: mockFhirAllergyIntoleranceResponse });
    renderWithSwr(React.createElement(AllergiesDetailedSummary, { patient: mockFhirPatient }));
    await waitForLoadingToFinish();

    expect(screen.getByRole('heading', { name: /allergies/i })).toBeInTheDocument();

    const expectedNonCodedAllergy = /non-coded allergen severe non-coded allergic reaction non coded allergic note/i;
    expect(screen.getByRole('row', { name: new RegExp(expectedNonCodedAllergy) })).toBeInTheDocument();
  });
});
