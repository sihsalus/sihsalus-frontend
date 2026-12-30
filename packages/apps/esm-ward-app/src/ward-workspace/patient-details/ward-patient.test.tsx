import { closeWorkspaceGroup2, ExtensionSlot } from '@openmrs/esm-framework';
import { getPatientChartStore } from '@openmrs/esm-patient-common-lib';
import { act, screen, waitFor, within } from '@testing-library/react';
import { vi } from 'vitest';
import { getPanel, openPatient, renderWard } from '../../../test-utils/render-ward';
import { signIn, startWardServer } from '../../../test-utils/ward-server';
import { patientChartPrivilege, wardPrivilege } from '../../constant';

const readMenu = () =>
  within(screen.getByRole('navigation'))
    .getAllByRole('button')
    .map(({ textContent }) => textContent);

/** What the ward tells the summary of the vital signs, which belongs to another app. */
const getVitalSignsState = () => {
  const [header] = vi
    .mocked(ExtensionSlot)
    .mock.calls.map(([props]) => props)
    .filter(({ name }) => name === 'ward-patient-workspace-header-slot');

  return header.state as { hideLinks: boolean; launchCustomVitalsForm(): void };
};

describe('The panel of a patient of the ward', () => {
  it('says who they are and offers what can be done for them', async () => {
    startWardServer();
    renderWard();
    await openPatient('Juan Vega');

    expect(getPanel().getByRole('heading', { name: 'Ward patient' })).toBeInTheDocument();
    expect(getPanel().getByText('Juan Vega')).toBeInTheDocument();
    expect(getPanel().getByText('M-01')).toBeInTheDocument();
    expect(readMenu()).toEqual(['Patient', 'Patient Note', 'Transfer', 'Discharge']);
    // The chart asks for a permission of its own.
    expect(getPanel().queryByRole('link')).not.toBeInTheDocument();
  });

  it('leads to their chart, and changes nothing for whoever can only look', async () => {
    startWardServer();
    signIn({ privileges: [wardPrivilege, patientChartPrivilege] });
    renderWard();
    await openPatient('Juan Vega');

    expect(getPanel().getByRole('link', { name: 'Open the patient chart' })).toHaveAttribute(
      'href',
      '/openmrs/spa/patient/juan/chart',
    );
    expect(readMenu()).toEqual(['Patient']);
    expect(getVitalSignsState().hideLinks).toBe(true);
  });

  it('takes their vital signs on the ward where they are', async () => {
    startWardServer();
    renderWard();
    await openPatient('Luis Soto');

    expect(getVitalSignsState().hideLinks).toBe(false);
    act(() => {
      getVitalSignsState().launchCustomVitalsForm();
    });

    expect(getPanel().getByText('luis on medicine')).toBeInTheDocument();
  });

  it('tells the panels of the chart whose they are, for as long as it is open', async () => {
    const readSharedPatient = () => getPatientChartStore().getState();
    startWardServer();
    renderWard();

    await openPatient('Juan Vega');
    await waitFor(() => expect(readSharedPatient().visitContext?.uuid).toBe('visit-juan'));
    expect(readSharedPatient()).toEqual(
      expect.objectContaining({ patient: expect.objectContaining({ id: 'juan' }), patientUuid: 'juan' }),
    );

    await openPatient('Luis Soto', 'Transfer');
    await waitFor(() => expect(readSharedPatient().visitContext?.uuid).toBe('visit-luis'));
    expect(readSharedPatient().patientUuid).toBe('luis');

    act(() => {
      void closeWorkspaceGroup2();
    });
    expect(readSharedPatient()).toEqual(
      expect.objectContaining({ patient: null, patientUuid: null, visitContext: null }),
    );
  });
});
