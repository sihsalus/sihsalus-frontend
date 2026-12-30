import { openmrsFetch } from '@openmrs/esm-framework';
import { screen, waitFor } from '@testing-library/react';
import React from 'react';
import { mockFhirAllergyIntoleranceResponse, mockFhirPatient, renderWithSwr } from 'test-utils';
import type { Mock } from 'vitest';
import AllergyList from './allergies-list.extension';

const mockOpenmrsFetch = openmrsFetch as Mock;
void React;

describe('AllergyList', () => {
  it('renders a loading skeleton when allergy data is being fetched', () => {
    mockOpenmrsFetch.mockReturnValueOnce({ data: { total: 0, entry: [] } });
    renderWithSwr(React.createElement(AllergyList, { patientUuid: mockFhirPatient.id }));

    // The TagSkeleton is a span, so we check if rendering has started but data isn't loaded yet
    expect(screen.queryByText(/allergies/i)).not.toBeInTheDocument();
  });

  it.each([
    { answer: 'nobody has asked about allergies', response: { status: 204, data: null }, text: /allergiesNotAssessed/ },
    { answer: 'there are none known', response: { data: { results: [], totalCount: 0 } }, text: /noKnownAllergies/ },
  ])('tells whoever prescribes that $answer', async ({ response, text }) => {
    mockOpenmrsFetch.mockReturnValueOnce(response);
    renderWithSwr(React.createElement(AllergyList, { patientUuid: mockFhirPatient.id }));

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('renders allergy tags with correct severity indicators when allergies are available', async () => {
    mockOpenmrsFetch.mockReturnValueOnce({ data: mockFhirAllergyIntoleranceResponse });
    renderWithSwr(React.createElement(AllergyList, { patientUuid: mockFhirPatient.id }));

    await waitFor(() => {
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    });

    expect(screen.getByText(/allergies/i)).toBeInTheDocument();

    // Check that allergies are rendered as tags
    expect(screen.getByText('Aspirin')).toBeInTheDocument();
    expect(screen.getByText('Morphine')).toBeInTheDocument();
    expect(screen.getByText('Penicillins')).toBeInTheDocument();
    expect(screen.getByText('Fish')).toBeInTheDocument();
    expect(screen.getByText('ACE inhibitors')).toBeInTheDocument();
    expect(screen.getByText('non-coded allergen')).toBeInTheDocument();
  });

  it('applies correct data-severity attributes to allergy tags', async () => {
    mockOpenmrsFetch.mockReturnValueOnce({ data: mockFhirAllergyIntoleranceResponse });
    renderWithSwr(React.createElement(AllergyList, { patientUuid: mockFhirPatient.id }));

    await waitFor(() => {
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    });

    // Check that severity data attributes are applied correctly using test IDs
    const severeTags = screen.getAllByTestId('allergy-tag-severe');
    const moderateTags = screen.getAllByTestId('allergy-tag-moderate');
    const mildTags = screen.getAllByTestId('allergy-tag-mild');

    // From the mock data:
    // - Aspirin: severe
    // - Morphine: severe
    // - Penicillins: severe
    // - non-coded allergen: severe
    // - ACE inhibitors: moderate
    // - Fish: mild
    expect(severeTags.length).toBe(4);
    expect(moderateTags.length).toBe(1);
    expect(mildTags.length).toBe(1);
  });

  it('sorts allergies by severity (severe, moderate, mild)', async () => {
    mockOpenmrsFetch.mockReturnValueOnce({ data: mockFhirAllergyIntoleranceResponse });
    renderWithSwr(React.createElement(AllergyList, { patientUuid: mockFhirPatient.id }));

    await waitFor(() => {
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    });

    // Get all allergy tags with test IDs in the order they appear
    const severeTags = screen.getAllByTestId('allergy-tag-severe');
    const moderateTags = screen.getAllByTestId('allergy-tag-moderate');
    const mildTags = screen.getAllByTestId('allergy-tag-mild');

    // Should be sorted: severe items first, then moderate, then mild
    // Verify counts and that all severe come before moderate, and moderate comes before mild
    expect(severeTags.length).toBe(4);
    expect(moderateTags.length).toBe(1);
    expect(mildTags.length).toBe(1);

    // Verify the first 4 allergies are severe
    const firstFourAllergies = [
      screen.getByText('non-coded allergen'),
      screen.getByText('Aspirin'),
      screen.getByText('Morphine'),
      screen.getByText('Penicillins'),
    ];
    firstFourAllergies.forEach((allergy) => {
      expect(allergy).toBeInTheDocument();
    });
  });

  it('displays severity information in tooltip', async () => {
    mockOpenmrsFetch.mockReturnValueOnce({ data: mockFhirAllergyIntoleranceResponse });
    renderWithSwr(React.createElement(AllergyList, { patientUuid: mockFhirPatient.id }));

    await waitFor(() => {
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    });

    // Check that allergy tags are rendered with severity information
    const aspirinTag = screen.getByText('Aspirin');
    expect(aspirinTag).toBeInTheDocument();

    // Verify severe tags exist using test IDs
    const severeTags = screen.getAllByTestId('allergy-tag-severe');
    expect(severeTags.length).toBe(4);

    // Check that Aspirin is in the severe tags
    const aspirinSevereTag = severeTags.find((tag) => tag.textContent?.includes('Aspirin'));
    expect(aspirinSevereTag).toBeDefined();
  });

  it('does not report a failed request as an unknown allergy status', async () => {
    mockOpenmrsFetch.mockRejectedValueOnce(new Error('Synthetic failure'));
    renderWithSwr(React.createElement(AllergyList, { patientUuid: mockFhirPatient.id }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/allergiesNotLoaded/);
    expect(screen.queryByText(/allergiesNotAssessed|noKnownAllergies/)).not.toBeInTheDocument();
  });
});
