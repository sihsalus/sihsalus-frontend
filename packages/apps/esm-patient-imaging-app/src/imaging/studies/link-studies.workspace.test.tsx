import { launchWorkspace, showSnackbar } from '@openmrs/esm-framework';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import * as imagingApi from '../../api/api';
import LinkStudiesWorkspace from './link-studies.workspace';

type NameOnlyProps = { name: string };
type ChildrenOnlyProps = { children: React.ReactNode };

vi.mock('@openmrs/esm-framework', async () => ({
  ...(await vi.importActual('@openmrs/esm-framework')),
  __esModule: true,
  launchWorkspace: vi.fn(),
  showSnackbar: vi.fn(),
  createErrorHandler: vi.fn(),
  useLayoutType: vi.fn(() => 'desktop'),
  ExtensionSlot: ({ name }: NameOnlyProps) => <div data-testid={`extension-slot-${name}`} />,
  ResponsiveWrapper: ({ children }: ChildrenOnlyProps) => <div data-testid="responsive-wrapper">{children}</div>,
}));

describe('LinkStudiesWorkspace', () => {
  const patientUuid = 'patient-123';
  const mockParam = vi.fn();
  const mockUseOrthancConfigurations = vi.spyOn(imagingApi, 'useOrthancConfigurations');
  const mockGetLinkStudies = vi.spyOn(imagingApi, 'getLinkStudies');

  const orthancConfigMock = [
    { id: 1, orthancBaseUrl: 'http://orthanc.local' },
    { id: 2, orthancBaseUrl: 'http://second-orthanc.local' },
  ];

  const setup = () => {
    return render(
      <LinkStudiesWorkspace
        patientUuid={patientUuid}
        closeWorkspace={mockParam}
        promptBeforeClosing={vi.fn()}
        closeWorkspaceWithSavedChanges={vi.fn()}
        setTitle={vi.fn()}
      />,
    );
  };

  const getServer = () => screen.getByRole('combobox', { name: 'Imaging server' });
  const selectOrthancServer = () => fireEvent.change(getServer(), { target: { value: '1' } });

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseOrthancConfigurations.mockReturnValue({ data: orthancConfigMock } as ReturnType<
      typeof imagingApi.useOrthancConfigurations
    >);
  });

  const mockSingleServer = () =>
    mockUseOrthancConfigurations.mockReturnValue({ data: orthancConfigMock.slice(0, 1) } as ReturnType<
      typeof imagingApi.useOrthancConfigurations
    >);

  it('offers the quick search first', () => {
    setup();

    expect(screen.getByRole('group', { name: 'Studies to search for' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'New ones since the last search' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'All of them (it may take a while)' })).not.toBeChecked();
    expect(getServer()).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('searches the only server without asking for it', async () => {
    mockSingleServer();
    mockGetLinkStudies.mockResolvedValue(undefined);
    setup();
    expect(getServer()).toHaveValue('1');
    fireEvent.click(screen.getByRole('radio', { name: 'All of them (it may take a while)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Search for studies' }));
    await waitFor(() =>
      expect(mockGetLinkStudies).toHaveBeenCalledWith('all', orthancConfigMock[0], expect.any(AbortController)),
    );
  });

  it('asks for the server when there are several', async () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Search for studies' }));
    expect(await screen.findByText('Select the imaging server')).toBeInTheDocument();
    expect(mockGetLinkStudies).not.toHaveBeenCalled();
  });

  it('explains why the search is not possible without servers', () => {
    mockUseOrthancConfigurations.mockReturnValue({ data: [] } as ReturnType<
      typeof imagingApi.useOrthancConfigurations
    >);
    setup();
    expect(screen.getByText('There is no imaging server yet. Ask support to add it.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Search for studies' })).toBeDisabled();
  });

  it('opens the studies found on the chosen server', async () => {
    mockGetLinkStudies.mockResolvedValue(undefined);
    setup();

    selectOrthancServer();
    fireEvent.click(screen.getByRole('button', { name: 'Search for studies' }));

    await waitFor(() => {
      expect(mockGetLinkStudies).toHaveBeenCalledWith('newest', orthancConfigMock[0], expect.any(AbortController));
      expect(mockParam).toHaveBeenCalled();
      expect(launchWorkspace).toHaveBeenCalledWith(expect.any(String), {
        configuration: orthancConfigMock[0],
        patientUuid,
      });
    });
  });

  it('shows error snackbar when getLinkStudies fails', async () => {
    const error = new Error('Server unreachable');
    mockGetLinkStudies.mockRejectedValue(error);
    setup();

    selectOrthancServer();
    fireEvent.click(screen.getByRole('button', { name: 'Search for studies' }));

    await waitFor(() => {
      expect(showSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'error',
          subtitle: 'The operation could not be completed. Refresh and check the result before trying again.',
        }),
      );
    });
  });

  it('closes workspace when Cancel button is clicked', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));
    expect(mockParam).toHaveBeenCalled();
  });
  it('locks synchronization and aborts without launching a workspace after unmount', async () => {
    let resolve: () => void;
    mockGetLinkStudies.mockImplementation(
      () =>
        new Promise<void>((done) => {
          resolve = done;
        }),
    );
    const rendered = setup();
    selectOrthancServer();
    fireEvent.click(screen.getByRole('button', { name: 'Search for studies' }));
    await waitFor(() => expect(mockGetLinkStudies).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: 'Search for studies' })).toBeDisabled();
    const controller = mockGetLinkStudies.mock.calls[0][2];
    rendered.unmount();
    expect(controller.signal.aborted).toBe(true);
    await act(async () => resolve());
    expect(launchWorkspace).not.toHaveBeenCalled();
    expect(mockParam).not.toHaveBeenCalled();
  });
});

vi.mock('../utils/use-imaging-access', () => ({ useImagingAccess: vi.fn(() => ({ canWrite: true, isOnline: true })) }));
