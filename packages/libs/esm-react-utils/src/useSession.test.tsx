import { getSessionStore, type SessionStore } from '@openmrs/esm-api';
import { createGlobalStore } from '@openmrs/esm-state';
import { act, render, screen } from '@testing-library/react';
import { Suspense } from 'react';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { __cleanup, useSession } from './useSession';

const mockSessionStore = createGlobalStore<SessionStore>('mockSessionStore', {
  loaded: false,
  session: null,
});

vi.mock('@openmrs/esm-api', () => ({
  getSessionStore: vi.fn(() => mockSessionStore),
}));

function Component() {
  const session = useSession();
  return <div>{JSON.stringify(session)}</div>;
}

describe('useSession', () => {
  afterAll(vi.clearAllMocks);

  beforeEach(() => {
    __cleanup();
    mockSessionStore.setState({ loaded: false, session: null });
  });

  it('should suspend and then resolve to the session', async () => {
    render(
      <Suspense fallback={'suspended'}>
        <Component />
      </Suspense>,
    );

    expect(screen.getByText('suspended')).toBeInTheDocument();
    act(() => {
      mockSessionStore.setState({
        loaded: true,
        session: { authenticated: false, sessionId: 'test1' },
      });
    });
    await screen.findByText(/"authenticated":false/);
  });

  it('should resolve immediately when the session is present', async () => {
    mockSessionStore.setState({
      loaded: true,
      session: { authenticated: false, sessionId: 'test2' },
    });
    render(
      <Suspense fallback={'suspended'}>
        <Component />
      </Suspense>,
    );
    expect(screen.getByText(/"authenticated":false/)).toBeInTheDocument();
  });

  it('should not return stale data when re-created', async () => {
    const { unmount } = render(
      <Suspense fallback={'suspended'}>
        <Component />
      </Suspense>,
    );
    expect(screen.getByText('suspended')).toBeInTheDocument();
    act(() => {
      mockSessionStore.setState({
        loaded: true,
        session: { authenticated: true, sessionId: 'test3' },
      });
    });
    await screen.findByText(/"authenticated":true/);
    unmount();
    mockSessionStore.setState({
      loaded: true,
      session: { authenticated: false, sessionId: 'test3' },
    });
    render(
      <Suspense fallback={'suspended'}>
        <Component />
      </Suspense>,
    );
    expect(screen.getByText(/"authenticated":false/)).toBeInTheDocument();
  });

  it('waits, without rendering again and again, when the session has been lost', async () => {
    const { unmount } = render(
      <Suspense fallback={'suspended'}>
        <Component />
      </Suspense>,
    );
    act(() => {
      mockSessionStore.setState({ loaded: true, session: { authenticated: true, sessionId: 'test4' } });
    });
    await screen.findByText(/"sessionId":"test4"/);
    unmount();
    mockSessionStore.setState({ loaded: false, session: null });
    vi.mocked(getSessionStore).mockClear();

    render(
      <Suspense fallback={'suspended'}>
        <Component />
      </Suspense>,
    );
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(screen.getByText('suspended')).toBeInTheDocument();
    expect(vi.mocked(getSessionStore).mock.calls.length).toBeLessThan(10);

    act(() => {
      mockSessionStore.setState({ loaded: true, session: { authenticated: true, sessionId: 'test5' } });
    });
    await screen.findByText(/"sessionId":"test5"/);
  });

  it('supports multiple instances of useSession that all receive updates', async () => {
    mockSessionStore.setState({
      loaded: true,
      session: { authenticated: false, sessionId: 'test2' },
    });
    render(
      <Suspense fallback={'suspended'}>
        <div data-testid="component1">
          <Component />
        </div>
        <div data-testid="component2">
          <Component />
        </div>
      </Suspense>,
    );
    expect(screen.getByTestId('component1')).toHaveTextContent(/"authenticated":false/);
    expect(screen.getByTestId('component2')).toHaveTextContent(/"authenticated":false/);
    act(() => {
      mockSessionStore.setState({
        loaded: true,
        session: { authenticated: true, sessionId: 'test3' },
      });
    });
    expect(screen.getByTestId('component1')).toHaveTextContent(/"authenticated":true/);
    expect(screen.getByTestId('component2')).toHaveTextContent(/"authenticated":true/);
  });
});
