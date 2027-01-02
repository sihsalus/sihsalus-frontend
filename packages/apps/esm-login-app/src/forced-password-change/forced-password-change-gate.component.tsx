import { Button, InlineLoading, InlineNotification, Tile } from '@carbon/react';
import {
  clearCurrentUser,
  navigate,
  refetchCurrentUser,
  type Session,
  useConfig,
  useConnectivity,
  useSession,
} from '@openmrs/esm-framework';
import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import ChangePasswordForm from '../change-password/change-password-form.component';
import { type ConfigSchema } from '../config-schema';

import {
  getForcedPasswordSafeSpaUrl,
  isForcedPasswordLogoutSpaRoute,
  isForcedPasswordSafeSpaRoute,
  requiresForcedPasswordChange,
} from './forced-password-change';
import styles from './forced-password-change-gate.module.scss';

const ForcedPasswordChangeGate: React.FC = () => {
  const { links, provider } = useConfig<ConfigSchema>();
  const session = useSession();
  const isOnline = useConnectivity();
  const { t } = useTranslation();
  const gateRef = useRef<HTMLElement>(null);
  const logoutInProgressRef = useRef(false);
  const routeTransitionTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const [navigationFailed, setNavigationFailed] = useState(false);
  const [safeRouteReady, setSafeRouteReady] = useState(isForcedPasswordSafeSpaRoute);
  const changeRequired = requiresForcedPasswordChange(session, provider.type);
  const providerCannotChangeLocalPassword = provider.type === 'custom';

  const clearRouteTransitionTimer = useCallback(() => {
    if (routeTransitionTimerRef.current !== null) {
      globalThis.clearTimeout(routeTransitionTimerRef.current);
      routeTransitionTimerRef.current = null;
    }
  }, []);

  const waitForSafeRoute = useCallback(() => {
    clearRouteTransitionTimer();
    routeTransitionTimerRef.current = globalThis.setTimeout(() => {
      routeTransitionTimerRef.current = null;
      const reachedSafeRoute = isForcedPasswordSafeSpaRoute();
      logoutInProgressRef.current = false;
      setSafeRouteReady(reachedSafeRoute);
      setNavigationFailed(!reachedSafeRoute);
    }, 5_000);
  }, [clearRouteTransitionTimer]);

  const moveToSafeRoute = useCallback(() => {
    logoutInProgressRef.current = false;
    setSafeRouteReady(false);
    setNavigationFailed(false);
    waitForSafeRoute();
    try {
      navigate({ to: getForcedPasswordSafeSpaUrl() });
    } catch {
      clearRouteTransitionTimer();
      setNavigationFailed(true);
    }
  }, [clearRouteTransitionTimer, waitForSafeRoute]);

  const handlePasswordChanged = useCallback(
    async (newPassword: string) => {
      // The server ends the session that was opened with the temporary password.
      const username = session.user?.username || session.user?.systemId;
      let renewedSession: Session;
      try {
        renewedSession = (await refetchCurrentUser(username, newPassword)).session;
      } catch {
        // The password did change: the login page is the way forward.
        clearCurrentUser();
        return;
      }
      if (requiresForcedPasswordChange(renewedSession, provider.type)) {
        throw new Error('The password change is still pending');
      }
    },
    [provider.type, session.user?.systemId, session.user?.username],
  );

  useLayoutEffect(() => {
    if (!changeRequired) {
      return;
    }

    gateRef.current?.focus();

    const handleRoutingComplete = () => {
      if (isForcedPasswordLogoutSpaRoute(globalThis.location.pathname)) {
        setSafeRouteReady(false);
        clearRouteTransitionTimer();
        return;
      }

      logoutInProgressRef.current = false;
      const isSafeRoute = isForcedPasswordSafeSpaRoute();
      setSafeRouteReady(isSafeRoute);
      clearRouteTransitionTimer();
      if (isSafeRoute) {
        setNavigationFailed(false);
      } else {
        moveToSafeRoute();
      }
    };
    const preventUnsafeRouting = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          cancelNavigation?: () => void;
          newUrl?: string;
        }>
      ).detail;
      let targetUrl: URL | null = null;
      try {
        targetUrl = new URL(detail?.newUrl ?? globalThis.location.href, globalThis.location.origin);
      } catch {
        // An invalid navigation target is unsafe and is handled below.
      }

      const isSameOrigin = targetUrl?.origin === globalThis.location.origin;
      const targetPath = targetUrl?.pathname ?? '';
      if (isSameOrigin && isForcedPasswordLogoutSpaRoute(targetPath)) {
        logoutInProgressRef.current = true;
        setSafeRouteReady(false);
        waitForSafeRoute();
        return;
      }

      if (!isSameOrigin || !isForcedPasswordSafeSpaRoute(targetPath)) {
        logoutInProgressRef.current = false;
        setSafeRouteReady(false);
        setNavigationFailed(false);
        waitForSafeRoute();
        if (detail?.cancelNavigation) {
          try {
            detail.cancelNavigation();
          } catch {
            moveToSafeRoute();
          }
        } else {
          moveToSafeRoute();
        }
      }
    };

    window.addEventListener('single-spa:before-routing-event', preventUnsafeRouting);
    window.addEventListener('single-spa:routing-event', handleRoutingComplete);
    if (!isForcedPasswordSafeSpaRoute()) {
      moveToSafeRoute();
    } else if (!safeRouteReady && !logoutInProgressRef.current) {
      // single-spa restores the previous URL silently when a navigation is
      // cancelled. Reconcile from the actual URL so Back cannot leave the gate
      // waiting forever for a routing-event that will not be emitted.
      clearRouteTransitionTimer();
      setSafeRouteReady(true);
    }

    return () => {
      window.removeEventListener('single-spa:before-routing-event', preventUnsafeRouting);
      window.removeEventListener('single-spa:routing-event', handleRoutingComplete);
    };
  }, [changeRequired, clearRouteTransitionTimer, moveToSafeRoute, safeRouteReady, waitForSafeRoute]);

  useLayoutEffect(() => {
    if (changeRequired || !isForcedPasswordSafeSpaRoute()) {
      return;
    }

    const target = session.authenticated
      ? session.sessionLocation
        ? links?.loginSuccess || `${globalThis.getOpenmrsSpaBase()}home`
        : `${globalThis.getOpenmrsSpaBase()}login/location`
      : `${globalThis.getOpenmrsSpaBase()}login`;
    navigate({ to: target });
  }, [changeRequired, links?.loginSuccess, session.authenticated, session.sessionLocation]);

  useLayoutEffect(() => clearRouteTransitionTimer, [clearRouteTransitionTimer]);

  if (!changeRequired) {
    return null;
  }

  const isBlocked = !isOnline || navigationFailed || providerCannotChangeLocalPassword;
  const title = isOnline
    ? t('forcedPasswordChangeRequired', 'You must change your password')
    : t('forcedPasswordChangeOffline', 'Connect to change your password');
  const detail = providerCannotChangeLocalPassword
    ? t(
        'forcedPasswordChangeCustomProviderDetail',
        'This account is marked for a local password change, but the configured login provider cannot complete it. Log out and ask an administrator for help.',
      )
    : isOnline
      ? t('forcedPasswordChangeRequiredDetail', 'Enter the password you were given and choose a new one to continue.')
      : t(
          'forcedPasswordChangeOfflineDetail',
          'The required password change needs a network connection. You cannot use SIHSALUS until it is complete.',
        );

  return (
    <main
      ref={gateRef}
      className={styles.overlay}
      aria-labelledby="forced-password-change-title"
      aria-live="assertive"
      tabIndex={-1}
    >
      <Tile className={styles.card}>
        <h1 id="forced-password-change-title" className={styles.title}>
          {title}
        </h1>
        <p className={styles.detail}>{detail}</p>
        {isBlocked ? (
          <>
            {(navigationFailed || providerCannotChangeLocalPassword) && (
              <>
                <InlineNotification
                  className={styles.notification}
                  kind="error"
                  hideCloseButton
                  lowContrast
                  title={
                    providerCannotChangeLocalPassword
                      ? t('forcedPasswordChangeNeedsAdmin', 'Administrator assistance is required')
                      : t('forcedPasswordChangeUnavailable', 'Password change could not be opened')
                  }
                  subtitle={
                    providerCannotChangeLocalPassword
                      ? undefined
                      : t(
                          'forcedPasswordChangeUnavailableDetail',
                          'Try again after checking the connection, or ask an administrator for help.',
                        )
                  }
                />
                {!providerCannotChangeLocalPassword && isOnline && (
                  <Button className={styles.retryButton} onClick={moveToSafeRoute}>
                    {t('retryPasswordChange', 'Try again')}
                  </Button>
                )}
              </>
            )}
          </>
        ) : safeRouteReady ? (
          <ChangePasswordForm onChanged={handlePasswordChanged} />
        ) : (
          <InlineLoading
            className={styles.loading}
            description={t('openingPasswordChange', 'Opening password change') + '...'}
          />
        )}
        <Button
          className={styles.logoutButton}
          kind="tertiary"
          onClick={() => navigate({ to: `${globalThis.getOpenmrsSpaBase()}logout` })}
        >
          {t('logout', 'Logout')}
        </Button>
      </Tile>
    </main>
  );
};

export default ForcedPasswordChangeGate;
