import {
  clearCurrentUser,
  type FetchResponse,
  getUserFacingErrorMessage,
  navigate,
  refetchCurrentUser,
  useConfig,
  useConnectivity,
  useSession,
} from '@openmrs/esm-framework';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockConfig } from '../../../../test-utils/mocks/login-config.mock';

import { changeUserPassword } from '../change-password/change-password.resource';

import ForcedPasswordChangeGate from './forced-password-change-gate.component';

const mockChangeUserPassword = vi.mocked(changeUserPassword);
const mockClearCurrentUser = vi.mocked(clearCurrentUser);
const mockGetUserFacingErrorMessage = vi.mocked(getUserFacingErrorMessage);
const mockNavigate = vi.mocked(navigate);
const mockRefetchCurrentUser = vi.mocked(refetchCurrentUser);
const mockUseConfig = vi.mocked(useConfig);
const mockUseConnectivity = vi.mocked(useConnectivity);
const mockUseSession = vi.mocked(useSession);

vi.mock('../change-password/change-password.resource', () => ({
  changeUserPassword: vi.fn(),
}));

function sessionWithForcePassword(value: unknown) {
  return {
    authenticated: true,
    sessionId: 'active-session',
    user: {
      uuid: 'user-uuid',
      username: 'synthetic-user',
      userProperties: { forcePassword: value },
    },
  } as never;
}

function routeTo(newUrl: string, cancelNavigation?: () => void) {
  act(() => {
    window.dispatchEvent(
      new CustomEvent('single-spa:before-routing-event', {
        detail: { newUrl: `${globalThis.location.origin}${newUrl}`, cancelNavigation },
      }),
    );
  });
}

async function submitNewPassword() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Old password'), 'SyntheticOld9');
  await user.type(screen.getByLabelText('New password'), 'SyntheticNew9');
  await user.type(screen.getByLabelText('Confirm new password'), 'SyntheticNew9');
  await user.click(screen.getByRole('button', { name: /change password/i }));
}

describe('ForcedPasswordChangeGate', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/openmrs/spa/login/forced-password');
    mockNavigate.mockReset();
    mockClearCurrentUser.mockReset();
    mockUseConfig.mockReturnValue(mockConfig);
    mockUseConnectivity.mockReturnValue(true);
    mockUseSession.mockReturnValue({ authenticated: false, sessionId: 'anonymous-session' });
    mockChangeUserPassword.mockReset().mockResolvedValue({} as FetchResponse<unknown>);
    mockRefetchCurrentUser
      .mockReset()
      .mockResolvedValue({ loaded: true, session: sessionWithForcePassword(undefined) });
    mockGetUserFacingErrorMessage.mockImplementation((error, fallback, options) => {
      const code = (error as { code?: string })?.code;
      return (code && options?.codeMessages?.[code]) || fallback;
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([true, 'true'])('blocks the SPA and asks for a new password when the session is flagged with %j', (value) => {
    mockUseSession.mockReturnValue(sessionWithForcePassword(value));

    render(<ForcedPasswordChangeGate />);

    expect(screen.getByRole('heading', { name: /must change your password/i })).toBeInTheDocument();
    expect(screen.getByLabelText('Old password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /logout/i })).toBeInTheDocument();
  });

  it.each([false, 'false', '1', undefined])('does nothing for the non-true value %j', (value) => {
    mockUseSession.mockReturnValue(sessionWithForcePassword(value));

    const { container } = render(<ForcedPasswordChangeGate />);

    expect(container).toBeEmptyDOMElement();
  });

  it('opens a new session with the new password after the change', async () => {
    mockUseSession.mockReturnValue(sessionWithForcePassword('true'));
    render(<ForcedPasswordChangeGate />);

    await submitNewPassword();

    await waitFor(() => expect(mockRefetchCurrentUser).toHaveBeenCalledWith('synthetic-user', 'SyntheticNew9'));
    expect(mockChangeUserPassword).toHaveBeenCalledWith('SyntheticOld9', 'SyntheticNew9');
    expect(screen.queryByText('Error changing password')).not.toBeInTheDocument();
    expect(mockClearCurrentUser).not.toHaveBeenCalled();
  });

  it('explains a wrong current password and lets the user try again', async () => {
    mockUseSession.mockReturnValue(sessionWithForcePassword('true'));
    mockChangeUserPassword.mockRejectedValueOnce({
      responseBody: { error: { message: 'Old password is not correct.' } },
    });
    render(<ForcedPasswordChangeGate />);

    await submitNewPassword();

    expect(await screen.findByText('The current password is incorrect')).toBeInTheDocument();
    expect(mockRefetchCurrentUser).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole('button', { name: /change password/i })).toBeEnabled());
  });

  it('reports an error if the change is still pending afterwards', async () => {
    mockUseSession.mockReturnValue(sessionWithForcePassword('true'));
    mockRefetchCurrentUser.mockResolvedValue({ loaded: true, session: sessionWithForcePassword('true') });
    render(<ForcedPasswordChangeGate />);

    await submitNewPassword();

    expect(await screen.findByText('Error changing password')).toBeInTheDocument();
  });

  it('falls back to the login page if the new session cannot be opened', async () => {
    mockUseSession.mockReturnValue(sessionWithForcePassword('true'));
    mockRefetchCurrentUser.mockRejectedValue(new Error('synthetic network failure'));
    render(<ForcedPasswordChangeGate />);

    await submitNewPassword();

    await waitFor(() => expect(mockClearCurrentUser).toHaveBeenCalledOnce());
  });

  it('sends an anonymous direct visit to the isolated route back to login', () => {
    render(<ForcedPasswordChangeGate />);

    expect(mockNavigate).toHaveBeenCalledWith({ to: '/openmrs/spa/login' });
  });

  it('sends an authenticated unmarked direct visit to its normal post-login route', () => {
    mockUseSession.mockReturnValue({
      authenticated: true,
      sessionId: 'active-session',
      sessionLocation: { uuid: 'location-uuid' },
      user: { uuid: 'user-uuid', username: 'synthetic-user', userProperties: {} },
    } as never);

    render(<ForcedPasswordChangeGate />);

    expect(mockNavigate).toHaveBeenCalledWith({ to: mockConfig.links.loginSuccess });
  });

  it('does not apply to the oauth2 provider', () => {
    mockUseConfig.mockReturnValue({ ...mockConfig, provider: { ...mockConfig.provider, type: 'oauth2' } });
    mockUseSession.mockReturnValue(sessionWithForcePassword('true'));

    const { container } = render(<ForcedPasswordChangeGate />);

    expect(container).toBeEmptyDOMElement();
  });

  it('keeps a custom provider fail-closed when the OpenMRS flag is present', () => {
    mockUseConfig.mockReturnValue({ ...mockConfig, provider: { ...mockConfig.provider, type: 'custom' } });
    mockUseSession.mockReturnValue(sessionWithForcePassword('true'));

    render(<ForcedPasswordChangeGate />);

    expect(screen.getByText(/administrator assistance is required/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /logout/i })).toBeInTheDocument();
    expect(screen.queryByLabelText('Old password')).not.toBeInTheDocument();
  });

  it('leaves a clinical deep link before showing the form', () => {
    window.history.replaceState({}, '', '/openmrs/spa/patient/synthetic-patient/chart');
    mockUseSession.mockReturnValue(sessionWithForcePassword('true'));

    render(<ForcedPasswordChangeGate />);

    expect(mockNavigate).toHaveBeenCalledWith({ to: '/openmrs/spa/login/forced-password' });
    expect(screen.queryByLabelText('Old password')).not.toBeInTheDocument();

    act(() => {
      window.history.replaceState({}, '', '/openmrs/spa/login/forced-password');
      window.dispatchEvent(new CustomEvent('single-spa:routing-event'));
    });

    expect(screen.getByLabelText('Old password')).toBeInTheDocument();
  });

  it('cancels Back navigation to a clinical route and stays on the form', async () => {
    mockUseSession.mockReturnValue(sessionWithForcePassword('true'));
    const cancelNavigation = vi.fn();
    render(<ForcedPasswordChangeGate />);

    routeTo('/openmrs/spa/patient/synthetic-patient/chart', cancelNavigation);

    expect(cancelNavigation).toHaveBeenCalledOnce();
    expect(await screen.findByLabelText('Old password')).toBeInTheDocument();
  });

  it('restores the isolated route when an unsafe routing event could not be cancelled', () => {
    mockUseSession.mockReturnValue(sessionWithForcePassword('true'));
    render(<ForcedPasswordChangeGate />);
    mockNavigate.mockClear();

    act(() => {
      window.history.replaceState({}, '', '/openmrs/spa/patient/synthetic-patient/chart');
      window.dispatchEvent(new CustomEvent('single-spa:routing-event'));
    });

    expect(mockNavigate).toHaveBeenCalledWith({ to: '/openmrs/spa/login/forced-password' });
  });

  it('rejects a cross-origin routing target even when its path resembles the isolated route', () => {
    mockUseSession.mockReturnValue(sessionWithForcePassword('true'));
    const cancelNavigation = vi.fn();
    render(<ForcedPasswordChangeGate />);

    act(() => {
      window.dispatchEvent(
        new CustomEvent('single-spa:before-routing-event', {
          detail: { newUrl: 'https://malicious.example/openmrs/spa/login/forced-password', cancelNavigation },
        }),
      );
    });

    expect(cancelNavigation).toHaveBeenCalledOnce();
  });

  it('permits logout routing and recovers if it is silently cancelled', async () => {
    vi.useFakeTimers();
    mockUseSession.mockReturnValue(sessionWithForcePassword('true'));
    const cancelNavigation = vi.fn();
    render(<ForcedPasswordChangeGate />);

    routeTo('/openmrs/spa/logout', cancelNavigation);

    expect(cancelNavigation).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Old password')).not.toBeInTheDocument();
    await act(async () => vi.advanceTimersByTimeAsync(5_000));
    expect(screen.getByLabelText('Old password')).toBeInTheDocument();
  });

  it('fails closed if the transition to the isolated route never completes', async () => {
    vi.useFakeTimers();
    window.history.replaceState({}, '', '/openmrs/spa/patient/synthetic-patient/chart');
    mockUseSession.mockReturnValue(sessionWithForcePassword('true'));
    render(<ForcedPasswordChangeGate />);

    await act(async () => vi.advanceTimersByTimeAsync(5_000));

    expect(screen.getByText(/password change could not be opened/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
    expect(screen.queryByLabelText('Old password')).not.toBeInTheDocument();
  });

  it('blocks while offline and shows the form when connectivity returns', async () => {
    mockUseConnectivity.mockReturnValue(false);
    mockUseSession.mockReturnValue(sessionWithForcePassword('true'));
    const user = userEvent.setup();
    const view = render(<ForcedPasswordChangeGate />);

    expect(screen.getByRole('heading', { name: /connect to change your password/i })).toBeInTheDocument();
    expect(screen.queryByLabelText('Old password')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /logout/i }));
    expect(mockNavigate).toHaveBeenCalledWith({ to: '/openmrs/spa/logout' });

    mockUseConnectivity.mockReturnValue(true);
    view.rerender(<ForcedPasswordChangeGate />);

    expect(screen.getByLabelText('Old password')).toBeInTheDocument();
  });
});
