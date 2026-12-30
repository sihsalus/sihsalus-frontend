import { openmrsFetch } from '@openmrs/esm-framework';
import { screen, waitFor } from '@testing-library/react';
import React from 'react';
import { mockFhirAllergyIntoleranceResponse, mockFhirPatient, renderWithSwr } from 'test-utils';
import type { Mock } from 'vitest';
import AllergiesTile from './allergies-tile.extension';

const mockOpenmrsFetch = openmrsFetch as Mock;
void React;

describe('AllergiesTile', () => {
  it.each([
    { answer: 'nobody has asked', response: { status: 204, data: null }, text: 'Not assessed. Ask the patient' },
    { answer: 'none is known', response: { data: { results: [], totalCount: 0 } }, text: 'No known allergies' },
  ])('tells that $answer', async ({ response, text }) => {
    mockOpenmrsFetch.mockReturnValueOnce(response);
    renderWithSwr(React.createElement(AllergiesTile, { patientUuid: mockFhirPatient.id }));

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it("renders a summary of the patient's allergy data when available", async () => {
    mockOpenmrsFetch.mockReturnValueOnce({ data: mockFhirAllergyIntoleranceResponse });
    renderWithSwr(React.createElement(AllergiesTile, { patientUuid: mockFhirPatient.id }));

    await waitFor(() => {
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    });

    expect(screen.getByText(/allergies/i)).toBeInTheDocument();
    expect(screen.getByText(/ACE inhibitors, Fish, Penicillins, Morphine, Aspirin/i)).toBeInTheDocument();
  });

  it('does not report a failed request as an unknown allergy status', async () => {
    mockOpenmrsFetch.mockRejectedValueOnce(new Error('Synthetic failure'));
    renderWithSwr(React.createElement(AllergiesTile, { patientUuid: mockFhirPatient.id }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be loaded/i);
    expect(screen.queryByText(/not assessed|no known allergies/i)).not.toBeInTheDocument();
  });
});
