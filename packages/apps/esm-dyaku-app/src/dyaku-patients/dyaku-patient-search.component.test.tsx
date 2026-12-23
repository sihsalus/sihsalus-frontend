import { openmrsFetch, showSnackbar, UserHasAccess, useConfig } from '@openmrs/esm-framework';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';

import {
  buildDyakuPatient,
  buildLocalPatient,
  type OpenmrsFetchMock,
  testConfig,
  testDni,
} from '../../test-utils/dyaku-fixtures';

import DyakuPatientSearch from './dyaku-patient-search.component';
import type { DyakuPatient, LocalPatient } from './dyaku-patients.types';

const mockOpenmrsFetch = openmrsFetch as unknown as OpenmrsFetchMock;
const mockUseConfig = vi.mocked(useConfig);
const mockUserHasAccess = vi.mocked(UserHasAccess);
const mockFetch = vi.fn();

let localPatients: Array<LocalPatient>;
let savedBodies: Array<unknown>;

const ok = (data: unknown) => ({ ok: true, status: 200, data });

function mockMinsa(...patients: Array<DyakuPatient>) {
  mockFetch.mockImplementation(async () => ({
    ok: true,
    json: async () => ({
      resourceType: 'Bundle',
      type: 'searchset',
      entry: patients.map((resource) => ({ resource })),
    }),
  }));
}

/** The server applies each save, so the screen must show what was really stored. */
function mockSaves(apply: () => LocalPatient) {
  const fallback = mockOpenmrsFetch.getMockImplementation();
  mockOpenmrsFetch.mockImplementation(async (url, options) => {
    if (options?.method !== 'POST' || url.includes('/idgen/')) {
      return fallback(url, options);
    }
    savedBodies.push(options.body);
    localPatients = [apply()];
    return ok({ uuid: 'local-uuid' });
  });
}

async function search(dni = testDni) {
  const user = userEvent.setup();
  renderWithSwr(<DyakuPatientSearch />);
  await user.type(screen.getByRole('textbox', { name: 'DNI' }), dni);
  await user.click(screen.getByRole('button', { name: 'Search' }));
  return user;
}

const getRow = (name: string) => screen.getByRole('row', { name: new RegExp(`^${name}`) });

beforeEach(() => {
  localPatients = [];
  savedBodies = [];
  mockUseConfig.mockReturnValue(testConfig);
  mockUserHasAccess.mockImplementation(({ children }) => <>{children}</>);
  mockFetch.mockReset();
  vi.stubGlobal('fetch', mockFetch);
  mockMinsa(buildDyakuPatient());
  mockOpenmrsFetch.mockReset();
  mockOpenmrsFetch.mockImplementation(async (url) => {
    if (url.includes('/patientidentifiertype/')) {
      return ok({
        uuid: url.includes('dni-uuid') ? 'dni-uuid' : 'hsc-uuid',
        retired: false,
        locationBehavior: 'NOT_USED',
      });
    }
    if (url.includes('/idgen/')) return ok({ identifier: 'HC-1' });
    // OpenMRS finds nobody when a search without a name has a parameter it does not know.
    const isKnownSearch = new URLSearchParams(url.split('?')[1]).get('s') === 'patientByIdentifier';
    return ok({ results: isKnownSearch ? localPatients : [] });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('search', () => {
  it('asks MINSA nothing until there is a complete DNI', async () => {
    const user = await search('1234567');

    expect(screen.getByText('Enter the 8 digits of the DNI')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'DNI' })).toHaveFocus();
    expect(mockFetch).not.toHaveBeenCalled();
    expect(mockOpenmrsFetch).not.toHaveBeenCalled();

    await user.type(screen.getByRole('textbox', { name: 'DNI' }), '8{Enter}');
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
    expect(mockFetch.mock.calls[0][0]).toContain('identifier=12345678');
  });

  it('offers the registration form when nobody has the patient', async () => {
    mockMinsa();
    await search();

    expect(await screen.findByText(`MINSA has no patient with DNI ${testDni}`)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to patient registration' })).toHaveAttribute(
      'href',
      '/openmrs/spa/patient-registration',
    );
  });

  it('opens the local chart when only SIH.SALUS has the patient', async () => {
    mockMinsa(buildDyakuPatient({ identifier: [{ value: testDni }] }));
    localPatients = [buildLocalPatient()];
    await search();

    expect(await screen.findByText('It has records with that number, but none with a valid DNI.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open chart' })).toHaveAttribute(
      'href',
      '/openmrs/spa/patient/local-uuid/chart',
    );
  });

  it('explains a failed query without technical details and tries again', async () => {
    mockFetch.mockRejectedValueOnce(new Error('PRIVATE-ID TRACE https://private.test'));
    const user = await search();

    expect(await screen.findByText('MINSA did not answer')).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('PRIVATE');

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'QUISPE MAMANI ANA LUCIA' })).toBeInTheDocument();
  });

  it('lets the user choose among several MINSA records', async () => {
    mockMinsa(
      buildDyakuPatient({ id: 'new', meta: { lastUpdated: '2026-03-02T12:00:00Z' } }),
      buildDyakuPatient({ id: 'old', name: [{ family: 'QUISPE', given: ['ANITA'] }] }),
    );
    const user = await search();

    expect(await screen.findByText('MINSA has 2 records with this DNI. Choose one:')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /updated 02-Mar-2026/ })).toBeChecked();

    await user.click(screen.getByRole('radio', { name: /^QUISPE ANITA/ }));
    expect(screen.getByRole('heading', { name: 'QUISPE ANITA' })).toBeInTheDocument();
  });
});

describe('patient that SIH.SALUS does not have', () => {
  it('registers the patient and then offers to complete the data', async () => {
    mockSaves(() => buildLocalPatient());
    const user = await search();

    expect(await screen.findByText('Not registered in SIH.SALUS')).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'SIH.SALUS' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Register patient' }));

    expect(await screen.findByText('Patient registered')).toBeInTheDocument();
    expect(screen.getByText(`DNI ${testDni} · HC HC-1`)).toBeInTheDocument();
    expect(screen.getByText('The data matches')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Register patient' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit data' })).toHaveAttribute(
      'href',
      '/openmrs/spa/patient/local-uuid/edit',
    );
    expect(savedBodies).toHaveLength(1);
  });

  it('does not offer to register again a patient that was saved but is not found', async () => {
    mockSaves(() => buildLocalPatient());
    const fallback = mockOpenmrsFetch.getMockImplementation();
    mockOpenmrsFetch.mockImplementation((url, options) =>
      url.startsWith('/ws/rest/v1/patient?') ? Promise.resolve(ok({ results: [] })) : fallback(url, options),
    );
    const user = await search();
    await user.click(await screen.findByRole('button', { name: 'Register patient' }));

    const message = await screen.findByText(/The server did not confirm the change\./);
    expect(message.closest('[role="alert"]')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Register patient' })).not.toBeInTheDocument();
    expect(savedBodies).toHaveLength(1);
  });

  it('says which data is missing instead of failing when saving', async () => {
    mockMinsa(buildDyakuPatient({ birthDate: '1990', gender: undefined }));
    await search();

    expect(await screen.findByText('MINSA lacks data to register the patient')).toBeInTheDocument();
    expect(screen.getByText('Sex, Date of birth')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Register patient' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to patient registration' })).toBeInTheDocument();
  });

  it('shows what the server really has when its answer is lost', async () => {
    mockSaves(() => buildLocalPatient());
    const fallback = mockOpenmrsFetch.getMockImplementation();
    mockOpenmrsFetch.mockImplementation(async (url, options) => {
      const answer = await fallback(url, options);
      if (options?.method === 'POST' && url === '/ws/rest/v1/patient') {
        throw new Error('PRIVATE-ID TRACE https://private.test');
      }
      return answer;
    });
    const user = await search();
    await user.click(await screen.findByRole('button', { name: 'Register patient' }));

    const message = await screen.findByText(/The server did not confirm the change\./);
    expect(message.closest('[role="alert"]')).toBeInTheDocument();
    expect(screen.getByText('The data matches')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Register patient' })).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('PRIVATE');
  });
});

describe('patient that SIH.SALUS already has', () => {
  it('asks for nothing when the data matches', async () => {
    localPatients = [buildLocalPatient()];
    await search();

    expect(await screen.findByText('The data matches')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Update/ })).not.toBeInTheDocument();
  });

  it('fills blanks by default and replaces local data only when the user marks it', async () => {
    const wrongSurname = {
      ...buildLocalPatient().person.preferredName,
      familyName2: 'Mamami',
    };
    localPatients = [buildLocalPatient({ preferredName: wrongSurname })];
    mockMinsa(buildDyakuPatient({ telecom: [{ system: 'phone', value: '987654321' }] }));
    mockSaves(() => buildLocalPatient({ attributes: [{ value: '987654321', attributeType: { uuid: 'phone-uuid' } }] }));
    const user = await search();

    expect(await screen.findByText('2 different items')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Phone' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Second surname' })).not.toBeChecked();
    expect(within(getRow('Second surname')).getByText('Mamami')).toBeInTheDocument();
    expect(within(getRow('Phone')).getByText('No data')).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: 'Second surname' }));
    await user.click(screen.getByRole('button', { name: 'Update 2 items' }));

    expect(await screen.findByText('The data matches')).toBeInTheDocument();
    expect(savedBodies).toEqual([
      {
        person: {
          names: [expect.objectContaining({ uuid: 'name-uuid', familyName: 'Quispe', familyName2: 'MAMANI' })],
          attributes: [{ attributeType: 'phone-uuid', value: '987654321' }],
        },
      },
    ]);
    expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'success', title: 'Data updated' }));
    await waitFor(() => expect(screen.getByRole('heading', { level: 2 })).toHaveFocus());
  });

  it('does not save without a choice', async () => {
    localPatients = [buildLocalPatient({ gender: 'M' })];
    await search();

    expect(await screen.findByText('1 different items')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Update' })).toBeDisabled();
  });

  it('sends the user to the patient search when the DNI is in several charts', async () => {
    localPatients = [buildLocalPatient(), buildLocalPatient({}, { uuid: 'another' })];
    await search();

    expect(await screen.findByText('It could not be compared with SIH.SALUS')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Find in SIH.SALUS' })).toHaveAttribute(
      'href',
      `/openmrs/spa/search?query=${testDni}`,
    );
    expect(screen.queryByText('Not registered in SIH.SALUS')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Register patient' })).not.toBeInTheDocument();
  });

  it('never offers to register when the local search failed', async () => {
    mockOpenmrsFetch.mockRejectedValueOnce({ status: 403 });
    const user = await search();

    expect(await screen.findByText('Check the connection and your permissions.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Register patient' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: 'Register patient' })).toBeInTheDocument();
  });
});

describe('when saving is not allowed', () => {
  it.each([
    ['the configuration disables it', { syncEnabled: false }, {}],
    ['the MINSA record is inactive', {}, { active: false }],
  ])('only compares if %s', async (_name, dyaku, changes) => {
    mockUseConfig.mockReturnValue({ dyaku: { ...testConfig.dyaku, ...dyaku } });
    mockMinsa(buildDyakuPatient(changes));
    localPatients = [buildLocalPatient({ gender: 'M' })];
    await search();

    expect(await screen.findByText('1 different items')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Update/ })).not.toBeInTheDocument();
  });

  it('hides the action from users without the privilege', async () => {
    mockUserHasAccess.mockImplementation(() => null);
    await search();

    expect(await screen.findByText('Not registered in SIH.SALUS')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Register patient' })).not.toBeInTheDocument();
  });
});
