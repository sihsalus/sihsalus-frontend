import { getDefaultsFromConfigSchema, useConfig, useLayoutType, useSession } from '@openmrs/esm-framework';
import { type OrderBasketItem } from '@openmrs/esm-patient-common-lib';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ComponentProps } from 'react';
import { mockSessionDataResponse } from 'test-utils';

import { type ConfigObject, configSchema } from '../../../config-schema';
import OrderableConceptSearchWorkspace from './orderable-concept-search.workspace';

const mocks = vi.hoisted(() => ({
  setOrders: vi.fn(),
  useOrderableConceptSets: vi.fn(),
  useOrderBasket: vi.fn(),
  useVisitDiagnoses: vi.fn(),
}));

vi.mock('@openmrs/esm-patient-common-lib', async (original) => ({
  ...(await original()),
  getPatientUuidFromStore: () => 'patient-uuid',
  useOrderableConceptSets: mocks.useOrderableConceptSets,
  useOrderBasket: mocks.useOrderBasket,
  useOrderType: () => ({ orderType: { display: 'Radiology Order' } }),
  useVisitDiagnoses: mocks.useVisitDiagnoses,
  useVisitOrOfflineVisit: () => ({ activeVisit: { uuid: 'visit-uuid' } }),
}));

const imagingTypeUuid = 'f9c5d0b8-8b5a-11e5-8e9b-12345678a01a';
const routine = 'bf3a08c6-cbe6-4f00-8e06-5f5437790b85';
const chest = { uuid: 'chest', display: 'EXAMEN RADIOLOGICO DE TORAX; INCIDENCIA FRONTAL' };
const chestVessels = { uuid: 'vessels', display: 'ANGIOGRAFIA POR TOMOGRAFIA COMPUTARIZADA DE TORAX' };
const pelvis = { uuid: 'pelvis', display: 'EXAMEN RADIOLOGICO, PELVIS; COMPLETO' };
const others = Array.from({ length: 60 }, (_, index) => ({ uuid: `other-${index}`, display: `ECOGRAFIA ${index}` }));

function renderWorkspace() {
  const props = {
    orderTypeUuid: imagingTypeUuid,
    setTitle: vi.fn(),
    closeWorkspace: vi.fn(),
    promptBeforeClosing: vi.fn(),
  } as unknown as ComponentProps<typeof OrderableConceptSearchWorkspace>;
  render(<OrderableConceptSearchWorkspace {...props} />);
}

const search = (term: string) => userEvent.type(screen.getByRole('searchbox'), term);
const resultOf = (name: string) => within(screen.getByText(name).closest('[role="listitem"]') as HTMLElement);

describe('search of orderable concepts', () => {
  beforeEach(() => {
    vi.mocked(useConfig).mockReturnValue(getDefaultsFromConfigSchema<ConfigObject>(configSchema));
    vi.mocked(useLayoutType).mockReturnValue('small-desktop');
    vi.mocked(useSession).mockReturnValue(mockSessionDataResponse.data);
    mocks.useOrderableConceptSets.mockReturnValue({
      concepts: [chest, chestVessels, pelvis, ...others],
      isLoading: false,
    });
    mocks.useOrderBasket.mockReturnValue({ orders: [], setOrders: mocks.setOrders });
    mocks.useVisitDiagnoses.mockReturnValue({ diagnoses: ['Neumonía'] });
  });

  it('asks for a word instead of drawing the whole catalog', () => {
    renderWorkspace();

    expect(screen.getByText('Type the name or the code. The catalog has 63 options.')).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });

  it('finds an examination with the words that professionals use', async () => {
    renderWorkspace();
    await search('radiografía de tórax');

    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByText(chest.display)).toBeInTheDocument();
  });

  it('lists first the names that are closest to what was typed', async () => {
    renderWorkspace();
    await search('tórax');

    const [first, second] = screen.getAllByRole('listitem');
    expect(first).toHaveTextContent(chest.display);
    expect(second).toHaveTextContent(chestVessels.display);
  });

  it('shows the first results and says how to reach the others', async () => {
    renderWorkspace();
    await search('ecografía');

    expect(screen.getAllByRole('listitem')).toHaveLength(50);
    expect(screen.getByText('These are the first 50. Add another word to narrow the search.')).toBeInTheDocument();
  });

  it('adds a routine order with the diagnosis of the visit, ready to sign', async () => {
    renderWorkspace();
    await search('tórax');
    await userEvent.click(resultOf(chest.display).getByRole('button', { name: /Add to basket/ }));

    expect(mocks.setOrders).toHaveBeenCalledWith([
      expect.objectContaining({
        concept: chest,
        isOrderIncomplete: false,
        orderReasonNonCoded: 'Neumonía',
        urgency: routine,
        urgencyCode: 'ROUTINE',
      }),
    ]);
  });

  it('keeps the order incomplete while the visit has no diagnosis', async () => {
    mocks.useVisitDiagnoses.mockReturnValue({ diagnoses: [] });
    renderWorkspace();
    await search('tórax');
    await userEvent.click(resultOf(chest.display).getByRole('button', { name: /Add to basket/ }));

    expect(mocks.setOrders).toHaveBeenCalledWith([expect.objectContaining({ isOrderIncomplete: true })]);
  });

  it('opens the form of the chosen examination, not the one already in the basket', async () => {
    const inBasket: OrderBasketItem = { action: 'NEW', display: chest.display, concept: chest, urgency: routine };
    mocks.useOrderBasket.mockReturnValue({ orders: [inBasket], setOrders: mocks.setOrders });
    renderWorkspace();
    await search('pelvis');
    await userEvent.click(resultOf(pelvis.display).getByRole('button', { name: /Order form/ }));

    expect(screen.getByText(pelvis.display)).toBeInTheDocument();
    expect(screen.queryByText(chest.display)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save order' })).toBeInTheDocument();
  });

  it('says that an order type has no catalog', () => {
    mocks.useOrderableConceptSets.mockReturnValue({ concepts: [], isLoading: false });
    vi.mocked(useConfig).mockReturnValue({
      ...getDefaultsFromConfigSchema<ConfigObject>(configSchema),
      orderTypes: [{ orderTypeUuid: imagingTypeUuid, orderableConceptSets: [] }],
    });
    renderWorkspace();

    expect(screen.getByText('This order type does not have a catalog to choose from yet.')).toBeInTheDocument();
  });
});
