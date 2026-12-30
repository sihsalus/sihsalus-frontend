import { getDefaultsFromConfigSchema, useConfig, useSession } from '@openmrs/esm-framework';
import { type OrderBasketItem } from '@openmrs/esm-patient-common-lib';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockSessionDataResponse } from 'test-utils';
import { type ConfigObject, configSchema } from '../../../config-schema';
import { OrderForm, type OrderFormProps } from './general-order-form.component';

const mocks = vi.hoisted(() => ({ setOrders: vi.fn(), useOrderBasket: vi.fn() }));
vi.mock('@openmrs/esm-patient-common-lib', async (original) => ({
  ...(await original()),
  useOrderBasket: mocks.useOrderBasket,
  useOrderType: () => ({ orderType: { display: 'Synthetic order' } }),
}));

const initialOrder: OrderBasketItem = {
  action: 'NEW',
  display: 'Synthetic order',
  uuid: 'synthetic-order',
  concept: { uuid: 'synthetic-concept', display: 'Synthetic concept' },
  urgency: 'ROUTINE',
  orderType: 'synthetic-order-type',
  isOrderIncomplete: true,
};
const otherOrder: OrderBasketItem = {
  ...initialOrder,
  uuid: 'synthetic-other-order',
  concept: { uuid: 'synthetic-other-concept', display: 'Synthetic other concept' },
};

beforeEach(() => {
  vi.mocked(useConfig).mockReturnValue({
    ...getDefaultsFromConfigSchema<ConfigObject>(configSchema),
    priorityConfigs: [{ conceptUuid: 'ROUTINE', label: 'Routine', urgency: 'ROUTINE' }],
  });
  vi.mocked(useSession).mockReturnValue(mockSessionDataResponse.data);
  mocks.useOrderBasket.mockReturnValue({ orders: [initialOrder, otherOrder], setOrders: mocks.setOrders });
});

function renderForm(order = initialOrder) {
  const returnToOrderBasket = vi.fn();
  render(
    <OrderForm
      initialOrder={order}
      orderTypeUuid="synthetic-order-type"
      promptBeforeClosing={vi.fn()}
      returnToOrderBasket={returnToOrderBasket}
    />,
  );
  return returnToOrderBasket;
}

function imagingForm(props: Partial<OrderFormProps> = {}) {
  return (
    <OrderForm
      initialOrder={initialOrder}
      orderTypeUuid="synthetic-order-type"
      promptBeforeClosing={vi.fn()}
      returnToOrderBasket={vi.fn()}
      requireDiagnosis
      {...props}
    />
  );
}

it('discards only the selected concept from the basket', async () => {
  const returnToOrderBasket = renderForm();
  await userEvent.click(screen.getByRole('button', { name: 'Discard' }));
  expect(mocks.setOrders).toHaveBeenCalledWith([otherOrder]);
  expect(returnToOrderBasket).toHaveBeenCalledWith(true);
});

it('retains order metadata when saving the validated form fields', async () => {
  renderForm();
  await userEvent.click(screen.getByRole('button', { name: 'Save order' }));
  await waitFor(() => expect(mocks.setOrders).toHaveBeenCalled());
  expect(mocks.setOrders).toHaveBeenCalledWith([
    expect.objectContaining({
      uuid: initialOrder.uuid,
      action: 'NEW',
      orderType: initialOrder.orderType,
      concept: initialOrder.concept,
      urgencyCode: 'ROUTINE',
      isOrderIncomplete: false,
    }),
    otherOrder,
  ]);
});

it('shows validation feedback and keeps the basket unchanged for an invalid order', async () => {
  renderForm({ ...initialOrder, concept: null });
  await userEvent.click(screen.getByRole('button', { name: 'Save order' }));
  expect(await screen.findByText('Please fill all required fields.')).toBeInTheDocument();
  expect(mocks.setOrders).not.toHaveBeenCalled();
});

it('does not save a request without its presumptive diagnosis', async () => {
  render(imagingForm());
  await userEvent.click(screen.getByRole('button', { name: 'Save order' }));

  expect(await screen.findByText('Write the presumptive diagnosis')).toBeInTheDocument();
  expect(mocks.setOrders).not.toHaveBeenCalled();
});

it('offers the diagnosis of the visit even when it arrives after the form is open', async () => {
  const { rerender } = render(imagingForm());
  rerender(imagingForm({ visitDiagnosis: 'Neumonía' }));

  expect(await screen.findByDisplayValue('Neumonía')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Save order' }));
  await waitFor(() => expect(mocks.setOrders).toHaveBeenCalled());
  expect(mocks.setOrders.mock.calls[0][0][0]).toMatchObject({ orderReasonNonCoded: 'Neumonía' });
});

it('never replaces the diagnosis that the professional wrote', async () => {
  const { rerender } = render(imagingForm());
  const diagnosis = screen.getByRole('textbox', { name: /Presumptive diagnosis/ });
  await userEvent.type(diagnosis, 'Fractura de radio');
  rerender(imagingForm({ visitDiagnosis: 'Neumonía' }));

  expect(diagnosis).toHaveValue('Fractura de radio');
});

it('shows the priority of an order that was saved without the institutional one', () => {
  vi.mocked(useConfig).mockReturnValue(getDefaultsFromConfigSchema<ConfigObject>(configSchema));
  renderForm({ ...initialOrder, urgency: 'ROUTINE' });

  expect(screen.getByRole('combobox', { name: 'Priority' })).toHaveDisplayValue('Rutina');
});

it('starts a new order as routine', () => {
  vi.mocked(useConfig).mockReturnValue(getDefaultsFromConfigSchema<ConfigObject>(configSchema));
  renderForm({ ...initialOrder, urgency: '' });

  expect(screen.getByRole('combobox', { name: 'Priority' })).toHaveDisplayValue('Rutina');
});
