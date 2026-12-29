import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { reportError } from '@openmrs/esm-error-handling';
import { Observable } from 'rxjs';
import {
  clearCurrentUser,
  getCurrentUser,
  getLoggedInUser,
  getSessionStore,
  refetchCurrentUser,
  sessionStore,
  setSessionLocation,
  setUserLanguage,
  setUserProperties,
  userHasAccess,
} from './current-user';
import type * as openmrsFetchExport from './openmrs-fetch';
import { openmrsFetch } from './openmrs-fetch';
import type { LoggedInUser, Privilege, Role, Session } from './types';

// Mock only the function calls, not constants
vi.mock('./openmrs-fetch', async () => {
  const actual = await vi.importActual<typeof openmrsFetchExport>('./openmrs-fetch');
  return {
    ...actual,
    openmrsFetch: vi.fn(),
  };
});

vi.mock('@openmrs/esm-error-handling', () => ({
  reportError: vi.fn(),
}));

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockReportError = vi.mocked(reportError);

// Helper to create mock fetch responses
function createMockFetchResponse<T>(data: T, ok = true): any {
  return {
    data,
    ok,
    status: ok ? 200 : 400,
    statusText: ok ? 'OK' : 'Bad Request',
    headers: new Headers(),
    redirected: false,
    type: 'basic' as const,
    url: '',
    clone: vi.fn(),
    body: null,
    bodyUsed: false,
    arrayBuffer: vi.fn(),
    blob: vi.fn(),
    formData: vi.fn(),
    json: vi.fn(),
    text: vi.fn(),
  };
}

describe('userHasAccess', () => {
  const createPrivilege = (display: string): Privilege => ({
    uuid: `${display}-uuid`,
    display,
    name: display,
  });

  const createRole = (display: string): Role => ({
    uuid: `${display}-uuid`,
    display,
    name: display,
  });

  const mockUser = {
    privileges: [
      createPrivilege('View Patients'),
      createPrivilege('Edit Patients'),
      createPrivilege('Delete Patients'),
    ],
    roles: [createRole('Clinician')],
  };

  const mockSuperUser = {
    privileges: [createPrivilege('View Patients')],
    roles: [createRole('System Developer')],
  };

  it('should return true when user has the required privilege', () => {
    expect(userHasAccess('View Patients', mockUser)).toBe(true);
  });

  it('should return false when user lacks the required privilege', () => {
    expect(userHasAccess('Manage Users', mockUser)).toBe(false);
  });

  it('should handle array of privileges (user needs ALL)', () => {
    expect(userHasAccess(['View Patients', 'Edit Patients'], mockUser)).toBe(true);
  });

  it('should return false when user lacks one of multiple required privileges', () => {
    expect(userHasAccess(['View Patients', 'Manage Users'], mockUser)).toBe(false);
  });

  it('should return true when user is undefined and no privilege is required', () => {
    // @ts-expect-error Testing with undefined user
    expect(userHasAccess(undefined, undefined)).toBe(true);
  });

  it('should return false when user is undefined and privilege is required', () => {
    // @ts-expect-error Testing with undefined user
    const result = userHasAccess('View Patients', undefined);
    expect(result).toBe(false);
  });

  it('should return true when no privilege is required and user exists', () => {
    expect(userHasAccess('', mockUser)).toBe(true);
  });

  it('should return true for super users regardless of privileges', () => {
    expect(userHasAccess('Manage Users', mockSuperUser)).toBe(true);
  });

  it('recognizes the SIHSALUS role that inherits System Developer access', () => {
    const userWithInheritedSuperUserRole = {
      privileges: [],
      roles: [createRole('Application: Has Super User Privileges')],
    };

    expect(userHasAccess('app:hoja.clinica', userWithInheritedSuperUserRole)).toBe(true);
  });

  it('recognizes System Developer by its stable role name when the display is localized', () => {
    const userWithLocalizedSuperUserRole = {
      privileges: [],
      roles: [
        {
          ...createRole('System Developer'),
          display: 'Desarrollador del sistema',
        },
      ],
    };

    expect(userHasAccess('app:hoja.clinica', userWithLocalizedSuperUserRole)).toBe(true);
  });

  it('does not treat a non-superuser system administration role as clinical access', () => {
    const systemAdministrator = {
      privileges: [],
      roles: [createRole('Organizational: System Administrator')],
    };

    expect(userHasAccess('app:hoja.clinica', systemAdministrator)).toBe(false);
  });

  it('should be case-sensitive for privilege names', () => {
    expect(userHasAccess('view patients', mockUser)).toBe(false);
  });

  it('accepts a legacy privilege when the frontend requires its renamed equivalent', () => {
    const userWithLegacyChartAccess = {
      privileges: [createPrivilege('app:clinical.chart')],
      roles: [createRole('Clinician')],
    };

    expect(userHasAccess('app:hoja.clinica', userWithLegacyChartAccess)).toBe(true);
  });

  it('accepts a renamed privilege when an extension still requires its legacy equivalent', () => {
    const userWithRenamedChartAccess = {
      privileges: [createPrivilege('app:hoja.clinica.consultaExterna')],
      roles: [createRole('Clinician')],
    };

    expect(userHasAccess('app:clinical.chart.consultaExterna', userWithRenamedChartAccess)).toBe(true);
  });

  it('does not infer parent privileges from a child privilege', () => {
    const userWithChartSummaryOnly = {
      privileges: [createPrivilege('app:clinical.chart.summary')],
      roles: [createRole('Clinician')],
    };

    expect(userHasAccess('app:hoja.clinica', userWithChartSummaryOnly)).toBe(false);
  });

  it('does not infer queue or chart access from the legacy admission privilege', () => {
    const admissionUser = {
      privileges: [createPrivilege('app:adt')],
      roles: [createRole('Admision')],
    };

    expect(userHasAccess('app:home.admision', admissionUser)).toBe(true);
    expect(userHasAccess('app:home.colasAtencion', admissionUser)).toBe(false);
    expect(userHasAccess('app:service-queues', admissionUser)).toBe(false);
    expect(userHasAccess('app:home.colasAtencion.editar', admissionUser)).toBe(false);
    expect(userHasAccess('app:hoja.clinica', admissionUser)).toBe(false);
  });

  it('should handle empty privilege array', () => {
    expect(userHasAccess([], mockUser)).toBe(true);
  });

  it.each([{}, { any: ['Manage Users'] }, 1, true, ['View Patients', {}]])(
    'denies malformed privilege requirements: %j',
    (requirement) => {
      // Configurations are JSON at runtime, even when TypeScript callers are typed.
      // @ts-expect-error Exercise invalid runtime configuration.
      expect(userHasAccess(requirement, mockUser)).toBe(false);
      // @ts-expect-error Invalid configuration must not grant a superuser bypass.
      expect(userHasAccess(requirement, mockSuperUser)).toBe(false);
    },
  );

  it('should return true when single privilege in array matches', () => {
    expect(userHasAccess(['View Patients'], mockUser)).toBe(true);
  });

  it('should return false when user has no privileges', () => {
    const userWithNoPrivileges = { privileges: [], roles: [] };
    const result = userHasAccess('View Patients', userWithNoPrivileges);
    expect(result).toBe(false);
  });
});

describe('clearCurrentUser', () => {
  it('should clear the session store', () => {
    clearCurrentUser();
    const state = sessionStore.getState();
    expect(state.loaded).toBe(true);
    expect(state.session?.authenticated).toBe(false);
    expect(state.session?.sessionId).toBe('');
  });
});

describe('setUserLanguage', () => {
  beforeEach(() => {
    document.documentElement.removeAttribute('lang');
  });

  it('should set document language from session locale', () => {
    const session: Session = {
      authenticated: true,
      sessionId: 'test-session',
      locale: 'en-US',
      user: {} as LoggedInUser,
    };

    setUserLanguage(session);
    expect(document.documentElement).toHaveAttribute('lang', 'en-US');
  });

  it('should set document language from user properties defaultLocale', () => {
    const session: Session = {
      authenticated: true,
      sessionId: 'test-session',
      user: {
        userProperties: {
          defaultLocale: 'fr-FR',
        },
      } as unknown as LoggedInUser,
    };

    setUserLanguage(session);
    expect(document.documentElement).toHaveAttribute('lang', 'fr-FR');
  });

  it('should prefer session locale over user properties', () => {
    const session: Session = {
      authenticated: true,
      sessionId: 'test-session',
      locale: 'es-ES',
      user: {
        userProperties: {
          defaultLocale: 'fr-FR',
        },
      } as unknown as LoggedInUser,
    };

    setUserLanguage(session);
    expect(document.documentElement).toHaveAttribute('lang', 'es-ES');
  });

  it('should convert underscores to hyphens in locale', () => {
    const session: Session = {
      authenticated: true,
      sessionId: 'test-session',
      locale: 'en_US',
      user: {} as LoggedInUser,
    };

    setUserLanguage(session);
    expect(document.documentElement).toHaveAttribute('lang', 'en-US');
  });

  it('should not set language if locale is invalid', () => {
    const session: Session = {
      authenticated: true,
      sessionId: 'test-session',
      locale: 'invalid-locale-xyz',
      user: {} as LoggedInUser,
    };

    setUserLanguage(session);
    expect(document.documentElement).not.toHaveAttribute('lang');
  });

  it('should not set language if locale is undefined', () => {
    const session: Session = {
      authenticated: true,
      sessionId: 'test-session',
      user: {} as LoggedInUser,
    };

    setUserLanguage(session);
    expect(document.documentElement).not.toHaveAttribute('lang');
  });

  it('should not update if language is already set to the same value', () => {
    document.documentElement.setAttribute('lang', 'en-US');
    const session: Session = {
      authenticated: true,
      sessionId: 'test-session',
      locale: 'en-US',
      user: {} as LoggedInUser,
    };

    const spy = vi.spyOn(document.documentElement, 'setAttribute');
    setUserLanguage(session);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('getLoggedInUser', () => {
  beforeEach(() => {
    // Reset session store
    sessionStore.setState({ loaded: false, session: null });
  });

  it('should return logged in user when session is loaded', async () => {
    const mockUser: LoggedInUser = {
      uuid: 'user-uuid',
      display: 'Test User',
      username: 'testuser',
      systemId: 'test-sys-id',
      userProperties: {},
      person: {} as any,
      privileges: [],
      roles: [],
      retired: false,
      locale: 'en',
      allowedLocales: ['en'],
    };

    sessionStore.setState({
      loaded: true,
      session: {
        authenticated: true,
        sessionId: 'test-session',
        user: mockUser,
      },
    });

    const user = await getLoggedInUser();
    expect(user).toEqual(mockUser);
  });

  it('should wait for session to load if not already loaded', async () => {
    const mockUser: LoggedInUser = {
      uuid: 'user-uuid',
      display: 'Test User',
      username: 'testuser',
      systemId: 'test-sys-id',
      userProperties: {},
      person: {} as any,
      privileges: [],
      roles: [],
      retired: false,
      locale: 'en',
      allowedLocales: ['en'],
    };

    const promise = getLoggedInUser();

    // Simulate session loading after a delay
    setTimeout(() => {
      sessionStore.setState({
        loaded: true,
        session: {
          authenticated: true,
          sessionId: 'test-session',
          user: mockUser,
        },
      });
    }, 10);

    const user = await promise;
    expect(user).toEqual(mockUser);
  });
});

describe('getCurrentUser', () => {
  let subscriptions: Array<{ unsubscribe?: () => void }> = [];

  beforeEach(() => {
    sessionStore.setState({ loaded: false, session: null });
    mockOpenmrsFetch.mockClear();
    // Mock openmrsFetch to prevent unhandled promise rejections
    mockOpenmrsFetch.mockResolvedValue(
      createMockFetchResponse({
        authenticated: false,
        sessionId: '',
      }),
    );
  });

  afterEach(() => {
    // Clean up any active subscriptions
    subscriptions.forEach((sub) => {
      sub.unsubscribe?.();
    });
    subscriptions = [];
  });

  it('should return an Observable', () => {
    const result = getCurrentUser();
    expect(result).toBeInstanceOf(Observable);
  });

  it('should emit user when session is loaded and includeAuthStatus is false', () => {
    return new Promise<void>((resolve) => {
      const mockUser: LoggedInUser = {
        uuid: 'user-uuid',
        display: 'Test User',
        username: 'testuser',
        systemId: 'test-sys-id',
        userProperties: {},
        person: {} as any,
        privileges: [],
        roles: [],
        retired: false,
        locale: 'en',
        allowedLocales: ['en'],
      };

      sessionStore.setState({
        loaded: true,
        session: {
          authenticated: true,
          sessionId: 'test-session',
          user: mockUser,
        },
      });

      const sub = getCurrentUser({ includeAuthStatus: false }).subscribe((user) => {
        expect(user).toEqual(mockUser);
        resolve();
      });
      subscriptions.push(sub);
    });
  });

  it('should emit full session when includeAuthStatus is true', () => {
    return new Promise<void>((resolve) => {
      const mockUser: LoggedInUser = {
        uuid: 'user-uuid',
        display: 'Test User',
        username: 'testuser',
        systemId: 'test-sys-id',
        userProperties: {},
        person: {} as any,
        privileges: [],
        roles: [],
        retired: false,
        locale: 'en',
        allowedLocales: ['en'],
      };

      const mockSession: Session = {
        authenticated: true,
        sessionId: 'test-session',
        user: mockUser,
      };

      sessionStore.setState({
        loaded: true,
        session: mockSession,
      });

      const sub = getCurrentUser({ includeAuthStatus: true }).subscribe((session) => {
        expect(session).toEqual(mockSession);
        resolve();
      });
      subscriptions.push(sub);
    });
  });

  it('should not emit when session is not loaded', () => {
    const handler = vi.fn();
    const sub = getCurrentUser({ includeAuthStatus: false }).subscribe(handler);
    subscriptions.push(sub);

    expect(handler).not.toHaveBeenCalled();
  });

  it('does not emit an undefined user for a loaded logged-out session', () => {
    sessionStore.setState({ loaded: true, session: { authenticated: false, sessionId: '' } });

    const userHandler = vi.fn();
    const sessionHandler = vi.fn();
    subscriptions.push(getCurrentUser({ includeAuthStatus: false }).subscribe(userHandler));
    subscriptions.push(getCurrentUser({ includeAuthStatus: true }).subscribe(sessionHandler));

    expect(userHandler).not.toHaveBeenCalled();
    expect(sessionHandler).toHaveBeenCalledWith({ authenticated: false, sessionId: '' });
  });

  it('should emit updates when session changes', () => {
    return new Promise<void>((resolve) => {
      const mockUser1: LoggedInUser = {
        uuid: 'user-1',
        display: 'User 1',
        username: 'user1',
        systemId: 'sys-1',
        userProperties: {},
        person: {} as any,
        privileges: [],
        roles: [],
        retired: false,
        locale: 'en',
        allowedLocales: ['en'],
      };

      const mockUser2: LoggedInUser = {
        uuid: 'user-2',
        display: 'User 2',
        username: 'user2',
        systemId: 'sys-2',
        userProperties: {},
        person: {} as any,
        privileges: [],
        roles: [],
        retired: false,
        locale: 'en',
        allowedLocales: ['en'],
      };

      const emittedUsers: LoggedInUser[] = [];

      sessionStore.setState({
        loaded: true,
        session: {
          authenticated: true,
          sessionId: 'session-1',
          user: mockUser1,
        },
      });

      const sub = getCurrentUser({ includeAuthStatus: false }).subscribe((user) => {
        emittedUsers.push(user);
        if (emittedUsers.length === 2) {
          expect(emittedUsers[0]).toEqual(mockUser1);
          expect(emittedUsers[1]).toEqual(mockUser2);
          resolve();
        }
      });
      subscriptions.push(sub);

      setTimeout(() => {
        sessionStore.setState({
          loaded: true,
          session: {
            authenticated: true,
            sessionId: 'session-2',
            user: mockUser2,
          },
        });
      }, 10);
    });
  });

  it('should allow unsubscribing', () => {
    const handler = vi.fn();
    const subscription = getCurrentUser({ includeAuthStatus: false }).subscribe(handler);
    subscriptions.push(subscription);

    sessionStore.setState({
      loaded: true,
      session: {
        authenticated: true,
        sessionId: 'test-session',
        user: {} as LoggedInUser,
      },
    });

    handler.mockClear();
    subscription.unsubscribe();

    sessionStore.setState({
      loaded: true,
      session: {
        authenticated: false,
        sessionId: 'new-session',
      },
    });

    expect(handler).not.toHaveBeenCalled();
  });
});

describe('refetchCurrentUser', () => {
  beforeEach(() => {
    sessionStore.setState({ loaded: false, session: null });
    mockOpenmrsFetch.mockClear();
  });

  it('should fetch user without credentials', async () => {
    const mockSession: Session = {
      authenticated: true,
      sessionId: 'test-session',
      user: {} as LoggedInUser,
    };

    mockOpenmrsFetch.mockResolvedValue(createMockFetchResponse(mockSession));

    await refetchCurrentUser();

    expect(mockOpenmrsFetch).toHaveBeenCalledWith(
      expect.stringContaining('/session'),
      expect.objectContaining({
        headers: {},
        cache: 'no-store',
      }),
    );
  });

  it('should use Basic Auth when username and password are provided', async () => {
    const mockSession: Session = {
      authenticated: true,
      sessionId: 'test-session',
      user: {} as LoggedInUser,
    };

    mockOpenmrsFetch.mockResolvedValue(createMockFetchResponse(mockSession));

    await refetchCurrentUser('testuser', 'testpass');

    const expectedAuth = `Basic ${btoa('testuser:testpass')}`;
    expect(mockOpenmrsFetch).toHaveBeenCalledWith(
      expect.stringContaining('/session'),
      expect.objectContaining({
        headers: {
          Authorization: expectedAuth,
        },
      }),
    );
  });

  it('should update session store on success', async () => {
    const mockUser: LoggedInUser = {
      uuid: 'user-uuid',
      display: 'Test User',
      username: 'testuser',
      systemId: 'test-sys-id',
      userProperties: {},
      person: {} as any,
      privileges: [],
      roles: [],
      retired: false,
      locale: 'en',
      allowedLocales: ['en'],
    };

    const mockSession: Session = {
      authenticated: true,
      sessionId: 'test-session',
      user: mockUser,
    };

    mockOpenmrsFetch.mockResolvedValue(createMockFetchResponse(mockSession));

    await refetchCurrentUser();

    const state = sessionStore.getState();
    expect(state.loaded).toBe(true);
    expect(state.session).toEqual(mockSession);
  });

  it('should handle fetch failure', async () => {
    mockOpenmrsFetch.mockRejectedValue(new Error('Network error'));

    await expect(refetchCurrentUser()).rejects.toMatchObject({
      loaded: false,
      session: null,
    });

    expect(mockReportError).toHaveBeenCalled();
  });
});

describe('session response ordering', () => {
  function deferredResponse() {
    let resolve!: (value: ReturnType<typeof createMockFetchResponse>) => void;
    let reject!: (reason: Error) => void;
    const promise = new Promise<ReturnType<typeof createMockFetchResponse>>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  }

  const priorSession: Session = { authenticated: true, sessionId: 'synthetic-prior-session', locale: 'es' };
  const newSession: Session = { authenticated: true, sessionId: 'synthetic-new-session', locale: 'en' };

  beforeEach(() => {
    clearCurrentUser();
    mockReportError.mockClear();
  });

  it.each(['refresh', 'location'])('does not restore a session after logout from a pending %s', async (kind) => {
    const pending = deferredResponse();
    mockOpenmrsFetch.mockReturnValueOnce(pending.promise);
    const operation =
      kind === 'refresh' ? refetchCurrentUser() : setSessionLocation('synthetic-location', new AbortController());
    clearCurrentUser();
    const loggedOut = sessionStore.getState();

    pending.resolve(createMockFetchResponse(priorSession));

    await expect(operation).resolves.toEqual(loggedOut);
    expect(sessionStore.getState()).toEqual(loggedOut);
  });

  it('keeps the newer session when an older refresh finishes last', async () => {
    const pending = deferredResponse();
    mockOpenmrsFetch.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(createMockFetchResponse(newSession));
    const oldOperation = refetchCurrentUser();
    await refetchCurrentUser();
    pending.resolve(createMockFetchResponse(priorSession));

    await expect(oldOperation).resolves.toMatchObject({ session: newSession });
    expect(sessionStore.getState()).toMatchObject({ session: newSession });
    expect(document.documentElement.lang).toBe('en');
  });

  it('does not clear a newer session or report an obsolete refresh failure', async () => {
    const pending = deferredResponse();
    mockOpenmrsFetch.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(createMockFetchResponse(newSession));
    const oldOperation = refetchCurrentUser();
    await refetchCurrentUser();
    pending.reject(new Error('Synthetic delayed network failure'));

    await expect(oldOperation).resolves.toMatchObject({ session: newSession });
    expect(sessionStore.getState()).toMatchObject({ session: newSession });
    expect(mockReportError).not.toHaveBeenCalled();
  });

  it.each([null, [], {}, { authenticated: 'true' }])('rejects an invalid session body: %j', async (body) => {
    mockOpenmrsFetch.mockResolvedValueOnce(createMockFetchResponse(body));
    await expect(refetchCurrentUser()).rejects.toMatchObject({ loaded: false, session: null });
    expect(sessionStore.getState()).toMatchObject({ loaded: false, session: null });
  });
});

describe('a server that does not answer', () => {
  const knownSession: Session = { authenticated: true, sessionId: 'synthetic-known-session' };
  const newSession: Session = { authenticated: true, sessionId: 'synthetic-new-session' };
  const unavailable = { response: { status: 503 } };

  function forgetSession() {
    clearCurrentUser();
    sessionStore.setState({ loaded: false, session: null });
  }

  beforeEach(() => {
    vi.useFakeTimers();
    mockOpenmrsFetch.mockReset();
    mockReportError.mockClear();
    forgetSession();
  });

  afterEach(() => {
    clearCurrentUser();
    vi.useRealTimers();
  });

  it('receives one request for all who need the session at the same time', async () => {
    mockOpenmrsFetch.mockResolvedValue(createMockFetchResponse(newSession));

    getSessionStore();
    getSessionStore();
    getCurrentUser();
    await vi.advanceTimersByTimeAsync(0);
    getSessionStore();

    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1);
    expect(sessionStore.getState()).toMatchObject({ loaded: true, session: newSession });
  });

  it('receives another request each time later, until there is a session', async () => {
    mockOpenmrsFetch.mockRejectedValue(unavailable);

    getSessionStore();
    await vi.advanceTimersByTimeAsync(0);
    getSessionStore();
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1);
    expect(sessionStore.getState()).toMatchObject({ loaded: false, error: unavailable });

    await vi.advanceTimersByTimeAsync(1_000);
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1_999);
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(2);

    mockOpenmrsFetch.mockResolvedValue(createMockFetchResponse(newSession));
    await vi.advanceTimersByTimeAsync(1);
    expect(sessionStore.getState()).toMatchObject({ loaded: true, session: newSession });

    await vi.advanceTimersByTimeAsync(30_000);
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(3);
    expect(mockReportError).toHaveBeenCalledTimes(1);
  });

  it('is never left alone for more than half a minute', async () => {
    mockOpenmrsFetch.mockRejectedValue(unavailable);
    getSessionStore();
    await vi.advanceTimersByTimeAsync(10 * 60_000);

    mockOpenmrsFetch.mockResolvedValue(createMockFetchResponse(newSession));
    await vi.advanceTimersByTimeAsync(30_000);

    expect(sessionStore.getState()).toMatchObject({ loaded: true, session: newSession });
  });

  it('does not make the application forget the session it knows', async () => {
    sessionStore.setState({ loaded: true, session: knownSession });
    mockOpenmrsFetch.mockRejectedValueOnce(unavailable);

    await expect(refetchCurrentUser()).rejects.toMatchObject({ loaded: false, session: null, error: unavailable });
    expect(sessionStore.getState()).toMatchObject({ loaded: true, session: knownSession });

    mockOpenmrsFetch.mockResolvedValueOnce(createMockFetchResponse(newSession));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(sessionStore.getState()).toMatchObject({ loaded: true, session: newSession });
  });

  it.each([401, 403])('is not the same as one that refuses the session with a %i', async (status) => {
    sessionStore.setState({ loaded: true, session: knownSession });
    mockOpenmrsFetch.mockRejectedValueOnce({ response: { status } });

    await expect(refetchCurrentUser()).rejects.toMatchObject({ loaded: false });

    expect(sessionStore.getState()).toMatchObject({ loaded: false, session: null });
  });

  it('is not asked again while somebody logs in, nor after logging out', async () => {
    mockOpenmrsFetch.mockRejectedValueOnce(unavailable);
    await expect(refetchCurrentUser()).rejects.toMatchObject({ loaded: false });

    mockOpenmrsFetch.mockReturnValueOnce(new Promise(() => {}));
    refetchCurrentUser('synthetic-user', 'synthetic-password');
    getSessionStore();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(2);

    mockOpenmrsFetch.mockRejectedValueOnce(unavailable);
    await expect(refetchCurrentUser()).rejects.toMatchObject({ loaded: false });
    clearCurrentUser();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(3);
  });
});

describe('setSessionLocation', () => {
  beforeEach(() => {
    mockOpenmrsFetch.mockClear();
  });

  it('should set session location with AbortController', async () => {
    const locationUuid = 'location-uuid-123';
    const abortController = new AbortController();
    const mockSession: Session = {
      authenticated: true,
      sessionId: 'test-session',
      sessionLocation: {
        uuid: locationUuid,
      } as any,
      user: {} as LoggedInUser,
    };

    mockOpenmrsFetch.mockResolvedValue(createMockFetchResponse(mockSession));

    await setSessionLocation(locationUuid, abortController);

    expect(mockOpenmrsFetch).toHaveBeenCalledWith(
      expect.stringContaining('/session'),
      expect.objectContaining({
        method: 'POST',
        body: { sessionLocation: locationUuid },
        headers: {
          'Content-Type': 'application/json',
        },
        signal: abortController.signal,
      }),
    );
  });

  it('should update session store with new location', async () => {
    const locationUuid = 'location-uuid-123';
    const abortController = new AbortController();
    const mockSession: Session = {
      authenticated: true,
      sessionId: 'test-session',
      sessionLocation: {
        uuid: locationUuid,
        display: 'Test Location',
      } as any,
      user: {} as LoggedInUser,
    };

    mockOpenmrsFetch.mockResolvedValue(createMockFetchResponse(mockSession));

    await setSessionLocation(locationUuid, abortController);

    const state = sessionStore.getState();
    expect(state.loaded).toBe(true);
    expect(state.session?.sessionLocation?.uuid).toBe(locationUuid);
  });
});

describe('setUserProperties', () => {
  beforeEach(() => {
    mockOpenmrsFetch.mockClear();
  });

  it('should set user properties and refetch session', async () => {
    const userUuid = 'user-uuid-123';
    const userProperties = {
      defaultLocale: 'en-US',
      favoriteColor: 'blue',
    };

    mockOpenmrsFetch
      .mockResolvedValueOnce(createMockFetchResponse({})) // First call to update properties
      .mockResolvedValueOnce(
        createMockFetchResponse({
          // Second call to refetch session
          authenticated: true,
          sessionId: 'test-session',
          user: {
            uuid: userUuid,
            userProperties,
          } as unknown as LoggedInUser,
        }),
      );

    await setUserProperties(userUuid, userProperties);

    expect(mockOpenmrsFetch).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining(`/user/${userUuid}`),
      expect.objectContaining({
        method: 'POST',
        body: { userProperties },
        headers: {
          'Content-Type': 'application/json',
        },
      }),
    );

    // Should refetch session after updating
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(2);
  });

  it('should use provided AbortController', async () => {
    const userUuid = 'user-uuid-123';
    const userProperties = { defaultLocale: 'fr-FR' };
    const abortController = new AbortController();

    mockOpenmrsFetch.mockResolvedValueOnce(createMockFetchResponse({})).mockResolvedValueOnce(
      createMockFetchResponse({
        authenticated: true,
        sessionId: 'test-session',
        user: {} as LoggedInUser,
      }),
    );

    await setUserProperties(userUuid, userProperties, abortController);

    expect(mockOpenmrsFetch).toHaveBeenNthCalledWith(
      1,
      expect.anything(),
      expect.objectContaining({
        signal: abortController.signal,
      }),
    );
  });

  it('should create AbortController if not provided', async () => {
    const userUuid = 'user-uuid-123';
    const userProperties = { defaultLocale: 'es-ES' };

    mockOpenmrsFetch.mockResolvedValueOnce(createMockFetchResponse({})).mockResolvedValueOnce(
      createMockFetchResponse({
        authenticated: true,
        sessionId: 'test-session',
        user: {} as LoggedInUser,
      }),
    );

    await setUserProperties(userUuid, userProperties);

    expect(mockOpenmrsFetch).toHaveBeenNthCalledWith(
      1,
      expect.anything(),
      expect.objectContaining({
        signal: expect.any(AbortSignal),
      }),
    );
  });
});
