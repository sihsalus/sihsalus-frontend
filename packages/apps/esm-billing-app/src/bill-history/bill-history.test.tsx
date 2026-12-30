import { launchWorkspace2, type Visit } from '@openmrs/esm-framework';
import { getPatientChartStore } from '@openmrs/esm-patient-common-lib';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';
import { readAmounts, readRows, signIn, startBillingServer } from '../../test-utils/billing-server';
import BillHistory from './bill-history.component';

const setVisitOfChart = (patientUuid: string | null, visitContext: Visit | null) =>
  act(() => getPatientChartStore().setState({ mutateVisitContext: null, patient: null, patientUuid, visitContext }));

describe('BillHistory', () => {
  afterEach(() => {
    setVisitOfChart(null, null);
  });

  it('lists the bills of the patient, and what is in each one', async () => {
    const user = userEvent.setup();
    startBillingServer();
    renderWithSwr(<BillHistory patientUuid="rosa" />);

    await waitFor(() =>
      expect(readRows()).toEqual([
        ['', expect.stringMatching(/^0002/), 'PEN 21.50', 'To be paid', 'Consultation, Paracetamol'],
        ['', expect.stringMatching(/^0001/), 'PEN 0.00of PEN 10.00', 'Paid', 'Consultation'],
      ]),
    );
    expect(screen.getByRole('link', { name: '0002' })).toHaveAttribute(
      'href',
      '/openmrs/spa/home/billing/patient/rosa/unpaid',
    );
    await user.click(screen.getByRole('button', { name: 'Details of Bill 0001' }));
    expect(readAmounts('Services')[0]).toEqual(['Consultation1 × PEN 10.00 · Cash', 'PEN 10.00']);
    expect(readAmounts('Payments')).toHaveLength(1);
  });

  it('makes a bill for the visit that the chart shows', async () => {
    const user = userEvent.setup();
    startBillingServer();
    setVisitOfChart('rosa', { uuid: 'yesterday' } as Visit);
    renderWithSwr(<BillHistory patientUuid="rosa" />);

    await user.click(await screen.findByRole('button', { name: 'New bill' }));
    expect(launchWorkspace2).toHaveBeenCalledWith('billing-form-workspace', {
      patientUuid: 'rosa',
      visitUuid: 'yesterday',
    });
  });

  it('says that the patient has none', async () => {
    startBillingServer({ bills: [] });
    renderWithSwr(<BillHistory patientUuid="rosa" />);

    expect(await screen.findByText('This patient has no bills.')).toBeInTheDocument();
  });

  it('only shows them to whoever cannot charge', async () => {
    startBillingServer();
    signIn({ privileges: ['app:hoja.clinica.facturacion'] });
    renderWithSwr(<BillHistory patientUuid="rosa" />);

    expect(await screen.findByText('0002')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New bill' })).not.toBeInTheDocument();
  });
});
