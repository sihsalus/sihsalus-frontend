import { Button, InlineLoading, InlineNotification, PasswordInput, TextInput, Tile } from '@carbon/react';
import {
  ArrowRightIcon,
  getCoreTranslation,
  interpolateUrl,
  navigate as openmrsNavigate,
  refetchCurrentUser,
  type Session,
  useConfig,
  useConnectivity,
  useSession,
} from '@openmrs/esm-framework';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import useSWR from 'swr';

import { type ConfigSchema } from '../config-schema';
import { requiresForcedPasswordChange } from '../forced-password-change/forced-password-change';
import { getLoginArtworkUrls } from '../login-artwork.component';
import Logo from '../logo.component';
import { buildSpaNavigationTarget, hardNavigate, isSafePostLoginTarget } from '../navigation';

import {
  getPasswordRecoveryCapability,
  requestPasswordRecovery,
  RECOVERY_IDENTIFIER_MAX_LENGTH,
} from '../password-recovery/password-recovery.resource';

import { LanguageSwitcher } from './language-switcher.component';
import styles from './login.module.scss';

export interface LoginReferrer {
  referrer?: string;
}

type LoginErrorKey = 'invalidCredentials' | 'accountLocked' | 'serverUnavailable' | 'sessionEndpointNotFound';
type LoginView = 'login' | 'passwordRecovery';

interface BuildInfo {
  version: string;
  gitSha: string;
  buildTime?: string;
}

/**
 * Reads the deployed build provenance from `<spaBase>/build-info.json`, which CI
 * stamps at image build time (see assemble-importmap.js / Dockerfile). Best-effort:
 * returns empty values when the file is absent (e.g. local dev) so the UI just
 * hides the version line instead of erroring.
 */
function useBuildInfo(): BuildInfo {
  const [buildInfo, setBuildInfo] = useState<BuildInfo>({ version: '', gitSha: '' });

  useEffect(() => {
    let active = true;
    const spaBase = typeof globalThis.getOpenmrsSpaBase === 'function' ? globalThis.getOpenmrsSpaBase() : '/';

    fetch(`${spaBase}build-info.json`, { headers: { Accept: 'application/json' } })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && typeof data.version === 'string') {
          setBuildInfo({ version: data.version, gitSha: data.gitSha ?? '', buildTime: data.buildTime });
        }
      })
      .catch(() => {
        // build-info.json is optional; ignore fetch/parse errors.
      });

    return () => {
      active = false;
    };
  }, []);

  return buildInfo;
}

// t('invalidCredentials', 'Invalid username or password')
// t('accountLocked', 'Too many failed attempts')
// t('accountLockedDetail', 'After {{attempts}} failed attempts your account is temporarily locked for about {{minutes}} minutes. Wait and try again, or ask an administrator to unlock it.')
// t('serverUnavailable', 'The authentication server is not responding. Please try again later.')
// t('sessionEndpointNotFound', 'The login service is not available at this backend address. Please contact support or try a different environment.')
const loginErrorFallbacks = {
  invalidCredentials: 'Invalid username or password',
  accountLocked: 'Account temporarily locked',
  serverUnavailable: 'The authentication server is not responding. Please try again later.',
  sessionEndpointNotFound:
    'The login service is not available at this backend address. Please contact support or try a different environment.',
} satisfies Record<LoginErrorKey, string>;

function getLoginErrorKey(error: unknown): LoginErrorKey {
  const session = (error as { session?: { backendUnavailable?: boolean } })?.session;
  const nestedError = (error as { error?: unknown })?.error;
  const errorToInspect = nestedError ?? error;
  const status = (errorToInspect as { response?: { status?: number } })?.response?.status;
  const message = errorToInspect instanceof Error ? errorToInspect.message : String(errorToInspect ?? '');

  if (session?.backendUnavailable) {
    return 'serverUnavailable';
  }

  if (status === 404 || /404|not found/i.test(message)) {
    return 'sessionEndpointNotFound';
  }

  if (status >= 500 || /failed to fetch|gateway timeout|status of 0|load failed|network/i.test(message)) {
    return 'serverUnavailable';
  }

  return 'invalidCredentials';
}

const Login: React.FC = () => {
  const {
    announcements = [],
    background = { image: '', color: '' },
    languageSwitcher,
    showPasswordOnSeparateScreen,
    provider: loginProvider,
    links: loginLinks,
    accountLockout,
  } = useConfig<ConfigSchema>();
  const isLoginEnabled = useConnectivity();
  const { t } = useTranslation();
  const session = useSession();
  const { authenticated, user } = session;
  const buildInfo = useBuildInfo();
  const location = useLocation() as unknown as Omit<Location, 'state'> & {
    state: LoginReferrer;
  };
  const navigate = useNavigate();

  const [errorMessage, setErrorMessage] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  // OpenMRS does not surface the lockout reason over REST: a locked account and a
  // wrong password both return `200 {authenticated:false}` with no message (verified
  // against the backend). So we can't *detect* a lockout — we track consecutive
  // failures per username and, once they reach the configured threshold, proactively
  // explain the lockout policy instead of the misleading "invalid credentials".
  const failedAttemptsRef = useRef(0);
  const lastAttemptedUserRef = useRef('');
  const [password, setPassword] = useState('');
  const [passwordInvalid, setPasswordInvalid] = useState(false);
  const [activeView, setActiveView] = useState<LoginView>('login');
  const [recoveryIdentifier, setRecoveryIdentifier] = useState('');
  const [recoveryIdentifierInvalid, setRecoveryIdentifierInvalid] = useState(false);
  const [recoverySubmitted, setRecoverySubmitted] = useState(false);
  const [recoveryPending, setRecoveryPending] = useState(false);
  const [recoveryError, setRecoveryError] = useState(false);
  const recoveryInFlight = useRef(false);
  const { data: recoveryEnabled, isLoading: recoveryCapabilityLoading } = useSWR(
    activeView === 'passwordRecovery' ? 'password-recovery-capability' : null,
    getPasswordRecoveryCapability,
    { shouldRetryOnError: false, revalidateOnFocus: false },
  );
  const [username, setUsername] = useState('');
  const [usernameInvalid, setUsernameInvalid] = useState(false);
  const [showPasswordField, setShowPasswordField] = useState(false);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const recoveryInputRef = useRef<HTMLInputElement>(null);
  const usernameInputRef = useRef<HTMLInputElement>(null);
  const authenticatedNavigationStartedRef = useRef(false);
  const openmrsLogoSrc = `${globalThis.getOpenmrsSpaBase()}logos/logo-openmrs.svg`;
  const pucpLogoSrc = `${globalThis.getOpenmrsSpaBase()}logos/logo-pucp.svg`;
  const santaClotildeLogoSrc = `${globalThis.getOpenmrsSpaBase()}logos/logo-santa-clotilde.png`;

  const redirectAuthenticatedSession = useCallback(
    (authenticatedSession: Session) => {
      if (authenticatedNavigationStartedRef.current) {
        return;
      }

      authenticatedNavigationStartedRef.current = true;
      if (requiresForcedPasswordChange(authenticatedSession, loginProvider.type)) {
        // The co-mounted global guard moves to an isolated login route and
        // verifies the Legacy destination before leaving the SPA.
        return;
      }

      if (authenticatedSession.sessionLocation) {
        const referrer = location.state?.referrer;
        const target = isSafePostLoginTarget(referrer)
          ? buildSpaNavigationTarget(referrer)
          : loginLinks?.loginSuccess || '/home';
        hardNavigate(target);
      } else {
        navigate('/login/location', { replace: true, state: location.state });
      }
    },
    [location.state, loginLinks?.loginSuccess, loginProvider.type, navigate],
  );

  useEffect(() => {
    if (authenticated && user) {
      if (!isLoggingIn) {
        redirectAuthenticatedSession(session);
      }
      return;
    }

    if (loginProvider.type === 'oauth2' || loginProvider.type === 'custom') {
      openmrsNavigate({ to: loginProvider.loginUrl });
    } else if (!username && location.pathname === '/login/confirm') {
      navigate('/login');
    }
  }, [
    authenticated,
    isLoggingIn,
    location.pathname,
    loginProvider,
    navigate,
    redirectAuthenticatedSession,
    session,
    user,
    username,
  ]);

  useEffect(() => {
    if (showPasswordOnSeparateScreen) {
      if (showPasswordField) {
        if (!passwordInputRef.current?.value) {
          passwordInputRef.current?.focus();
        }
      } else {
        usernameInputRef.current?.focus();
      }
    }
  }, [showPasswordField, showPasswordOnSeparateScreen]);

  useEffect(() => {
    if (activeView === 'passwordRecovery') {
      recoveryInputRef.current?.focus();
    }
  }, [activeView]);

  const continueLogin = useCallback(() => {
    const currentUsername = usernameInputRef.current?.value?.trim();
    const isInvalid = !currentUsername;
    setUsernameInvalid(isInvalid);

    if (currentUsername) {
      // If credentials were autofilled, input onChange might not have been called
      setUsername(currentUsername);
      setShowPasswordField(true);
    } else {
      usernameInputRef.current?.focus();
    }
  }, []);

  const changeUsername = useCallback((evt: React.ChangeEvent<HTMLInputElement>) => {
    setUsername(evt.target.value);
    if (evt.target.value.trim()) {
      setUsernameInvalid(false);
    }
  }, []);
  const changePassword = useCallback((evt: React.ChangeEvent<HTMLInputElement>) => {
    setPassword(evt.target.value);
    if (evt.target.value.trim()) {
      setPasswordInvalid(false);
    }
  }, []);
  const changeRecoveryIdentifier = useCallback((evt: React.ChangeEvent<HTMLInputElement>) => {
    setRecoveryIdentifier(evt.target.value);
    setRecoveryError(false);
    if (evt.target.value.trim()) {
      setRecoveryIdentifierInvalid(false);
    }
    setRecoverySubmitted(false);
  }, []);

  const openPasswordRecovery = useCallback(() => {
    setErrorMessage('');
    setRecoveryIdentifier(username.trim());
    setRecoveryIdentifierInvalid(false);
    setRecoverySubmitted(false);
    setRecoveryError(false);
    setActiveView('passwordRecovery');
  }, [username]);

  const returnToLogin = useCallback(() => {
    setActiveView('login');
    setRecoveryIdentifierInvalid(false);
    setRecoverySubmitted(false);
    setTimeout(() => usernameInputRef.current?.focus(), 0);
  }, []);

  const containerStyle = useMemo<React.CSSProperties>(() => {
    if (background.image) {
      return {
        '--login-bg-image': `url(${interpolateUrl(background.image)})`,
      } as React.CSSProperties;
    }
    if (background.color) {
      return { '--login-bg-color': background.color } as React.CSSProperties;
    }
    const { avif, png } = getLoginArtworkUrls();
    return {
      '--login-bg-image': `url("${png}")`,
      '--login-bg-image-set': `image-set(url("${avif}") type("image/avif"), url("${png}") type("image/png"))`,
    } as React.CSSProperties;
  }, [background]);

  const handleSubmit = useCallback(
    async (evt: React.FormEvent<HTMLFormElement>) => {
      evt.preventDefault();
      evt.stopPropagation();

      // If credentials were autofilled, input onChange might not have been called
      const currentUsername = (usernameInputRef.current?.value || username).trim();
      const currentPassword = passwordInputRef.current?.value || password;
      const isUsernameInvalid = !currentUsername;

      setUsernameInvalid(isUsernameInvalid);
      if (isUsernameInvalid) {
        usernameInputRef.current?.focus();
        return false;
      }

      if (showPasswordOnSeparateScreen && !showPasswordField) {
        continueLogin();
        return false;
      }

      const isPasswordInvalid = !currentPassword || !currentPassword.trim();
      setPasswordInvalid(isPasswordInvalid);
      if (isPasswordInvalid) {
        passwordInputRef.current?.focus();
        return false;
      }

      // Reset the failure streak when the attempted username changes.
      if (lastAttemptedUserRef.current !== currentUsername) {
        lastAttemptedUserRef.current = currentUsername;
        failedAttemptsRef.current = 0;
      }

      // A credential failure becomes the lockout guidance once the streak reaches the
      // configured threshold (mirror of the backend `allowedFailedLoginsBeforeLockout`).
      // Transport errors (server/endpoint) are surfaced as-is.
      const resolveFailureKey = (baseKey: LoginErrorKey): LoginErrorKey => {
        // Only credential failures count toward a lockout; a server/endpoint outage
        // is not a failed attempt and must not inflate the streak.
        if (baseKey !== 'invalidCredentials') {
          return baseKey;
        }
        failedAttemptsRef.current += 1;
        return failedAttemptsRef.current >= accountLockout.failedAttemptsBeforeLockout ? 'accountLocked' : baseKey;
      };

      const clearInputsAfterFailure = () => {
        setUsername('');
        setPassword('');
        setUsernameInvalid(false);
        setPasswordInvalid(false);
        if (showPasswordOnSeparateScreen) {
          setShowPasswordField(false);
        }
      };

      try {
        setIsLoggingIn(true);
        const sessionStore = await refetchCurrentUser(currentUsername, currentPassword);
        const session = sessionStore.session;
        const authenticated = sessionStore?.session?.authenticated;

        if (authenticated) {
          failedAttemptsRef.current = 0;
          redirectAuthenticatedSession(session);
        } else {
          setErrorMessage(resolveFailureKey(getLoginErrorKey({ session })));
          clearInputsAfterFailure();
        }

        return true;
      } catch (error: unknown) {
        setErrorMessage(resolveFailureKey(getLoginErrorKey(error)));
        clearInputsAfterFailure();
      } finally {
        setIsLoggingIn(false);
      }
    },
    [
      username,
      password,
      showPasswordOnSeparateScreen,
      showPasswordField,
      continueLogin,
      accountLockout.failedAttemptsBeforeLockout,
      redirectAuthenticatedSession,
    ],
  );

  const handleRecoverySubmit = useCallback(
    async (evt: React.FormEvent<HTMLFormElement>) => {
      evt.preventDefault();
      if (recoveryInFlight.current || recoveryCapabilityLoading || !isLoginEnabled) {
        return;
      }
      const identifier = recoveryIdentifier.trim();
      const isInvalid = !identifier || Array.from(identifier).length > RECOVERY_IDENTIFIER_MAX_LENGTH;
      setRecoveryIdentifierInvalid(isInvalid);
      if (isInvalid) {
        recoveryInputRef.current?.focus();
        return;
      }
      setRecoveryError(false);
      if (!recoveryEnabled) {
        setRecoverySubmitted(true);
        return;
      }
      recoveryInFlight.current = true;
      setRecoveryPending(true);
      setRecoverySubmitted(false);
      try {
        await requestPasswordRecovery(identifier);
        setRecoverySubmitted(true);
      } catch {
        setRecoveryError(true);
      } finally {
        recoveryInFlight.current = false;
        setRecoveryPending(false);
      }
    },
    [recoveryIdentifier, recoveryEnabled, recoveryCapabilityLoading, isLoginEnabled],
  );

  if (!loginProvider || loginProvider.type === 'basic') {
    return (
      <div className={styles.container} style={containerStyle} data-testid="login-container">
        <main className={styles.loginLayout}>
          <h1 className={styles.srOnly}>{t('login', 'Log in')}</h1>
          <div className={styles.imagePanel} aria-hidden="true" />
          <div className={styles.formPanel}>
            <LanguageSwitcher locales={languageSwitcher.locales} />
            {announcements.length > 0 && (
              <div className={styles.announcements}>
                {announcements.map((announcement, index) => (
                  <InlineNotification
                    key={`${announcement.kind}-${announcement.title}-${announcement.text}-${index}`}
                    kind={announcement.kind}
                    title={announcement.title ? t(announcement.title) : ''}
                    subtitle={t(announcement.text)}
                    lowContrast
                    hideCloseButton
                  />
                ))}
              </div>
            )}
            <Tile className={styles.loginCard}>
              <div className={styles.center}>
                <Logo t={t} />
              </div>
              {activeView === 'login' ? (
                <form onSubmit={handleSubmit} noValidate>
                  <div className={styles.inputGroup}>
                    <TextInput
                      id="username"
                      type="text"
                      name="username"
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      labelText={t('username', 'Username')}
                      value={username}
                      onChange={changeUsername}
                      ref={usernameInputRef}
                      required
                      invalid={usernameInvalid}
                      invalidText={t('validValueRequired', 'A valid value is required')}
                      autoFocus
                    />
                    {showPasswordOnSeparateScreen ? (
                      <>
                        <div className={showPasswordField ? undefined : styles.hiddenPasswordField}>
                          <PasswordInput
                            id="password"
                            labelText={t('password', 'Password')}
                            name="password"
                            autoComplete="current-password"
                            onChange={changePassword}
                            ref={passwordInputRef}
                            required
                            invalid={showPasswordField && passwordInvalid}
                            value={password}
                            showPasswordLabel={t('showPassword', 'Show password')}
                            invalidText={t('validValueRequired', 'A valid value is required')}
                            aria-hidden={!showPasswordField}
                            tabIndex={showPasswordField ? 0 : -1}
                          />
                        </div>
                        {showPasswordField ? (
                          <Button
                            type="submit"
                            className={styles.continueButton}
                            renderIcon={(props) => <ArrowRightIcon size={24} {...props} />}
                            iconDescription={t('loginButtonIconDescription', 'Log in button')}
                            disabled={!isLoginEnabled || isLoggingIn}
                          >
                            {isLoggingIn ? (
                              <InlineLoading
                                className={styles.loader}
                                description={t('loggingIn', 'Logging in') + '...'}
                              />
                            ) : (
                              t('login', 'Log in')
                            )}
                          </Button>
                        ) : (
                          <Button
                            type="submit"
                            className={styles.continueButton}
                            renderIcon={(props) => <ArrowRightIcon size={24} {...props} />}
                            iconDescription={t('continueToPassword', 'Continue to password')}
                            onClick={(evt) => {
                              evt.preventDefault();
                              continueLogin();
                            }}
                            disabled={!isLoginEnabled}
                          >
                            {t('continue', 'Continue')}
                          </Button>
                        )}
                      </>
                    ) : (
                      <>
                        <PasswordInput
                          id="password"
                          labelText={t('password', 'Password')}
                          name="password"
                          autoComplete="current-password"
                          onChange={changePassword}
                          ref={passwordInputRef}
                          required
                          invalid={passwordInvalid}
                          value={password}
                          showPasswordLabel={t('showPassword', 'Show password')}
                          invalidText={t('validValueRequired', 'A valid value is required')}
                        />
                        <Button
                          type="submit"
                          className={styles.continueButton}
                          renderIcon={(props) => <ArrowRightIcon size={24} {...props} />}
                          iconDescription={t('loginButtonIconDescription', 'Log in button')}
                          disabled={!isLoginEnabled || isLoggingIn}
                        >
                          {isLoggingIn ? (
                            <InlineLoading
                              className={styles.loader}
                              description={t('loggingIn', 'Logging in') + '...'}
                            />
                          ) : (
                            t('login', 'Log in')
                          )}
                        </Button>
                      </>
                    )}
                  </div>
                  <Button
                    type="button"
                    kind="ghost"
                    size="sm"
                    className={styles.recoveryLinkButton}
                    onClick={openPasswordRecovery}
                  >
                    {t('forgotPassword', 'Forgot your password?')}
                  </Button>
                  {errorMessage &&
                    (errorMessage === 'accountLocked' ? (
                      <div className={styles.errorMessage}>
                        <InlineNotification
                          kind="warning"
                          subtitle={t(
                            'accountLockedDetail',
                            'After {{attempts}} failed attempts your account is temporarily locked for about {{minutes}} minutes. Wait and try again, or ask an administrator to unlock it.',
                            {
                              attempts: accountLockout.failedAttemptsBeforeLockout,
                              minutes: accountLockout.retryAfterMinutes,
                            },
                          )}
                          title={t('accountLocked', 'Too many failed attempts')}
                          onClick={() => setErrorMessage('')}
                        />
                      </div>
                    ) : (
                      <div className={styles.errorMessage}>
                        <InlineNotification
                          kind="error"
                          subtitle={t(errorMessage, loginErrorFallbacks[errorMessage as LoginErrorKey])}
                          title={getCoreTranslation('error')}
                          onClick={() => setErrorMessage('')}
                        />
                      </div>
                    ))}
                </form>
              ) : (
                <form className={styles.recoveryForm} onSubmit={handleRecoverySubmit} noValidate>
                  <div className={styles.recoveryHeader}>
                    <h2 className={styles.recoveryTitle}>{t('recoverPassword', 'Recover password')}</h2>
                    <p className={styles.recoveryDescription}>
                      {t(
                        recoveryEnabled ? 'recoverPasswordEmailHelp' : 'recoverPasswordHelp',
                        recoveryEnabled
                          ? 'Enter your username or registered email to request a recovery link.'
                          : 'Enter your username so the facility administrator can identify your account and reset your password.',
                      )}
                    </p>
                  </div>
                  <div className={styles.inputGroup}>
                    <TextInput
                      id="password-recovery-identifier"
                      type="text"
                      name="password-recovery-identifier"
                      autoComplete="username"
                      labelText={
                        recoveryEnabled
                          ? t('passwordRecoveryIdentifier', 'Username or registered email')
                          : t('passwordRecoveryUsername', 'Username')
                      }
                      helperText={t('passwordRecoveryIdentifierLength', '{{count}} / {{max}} characters', {
                        count: Array.from(recoveryIdentifier.trim()).length,
                        max: RECOVERY_IDENTIFIER_MAX_LENGTH,
                      })}
                      disabled={recoveryPending}
                      value={recoveryIdentifier}
                      onChange={changeRecoveryIdentifier}
                      ref={recoveryInputRef}
                      required
                      invalid={recoveryIdentifierInvalid}
                      invalidText={
                        Array.from(recoveryIdentifier.trim()).length > RECOVERY_IDENTIFIER_MAX_LENGTH
                          ? t('passwordRecoveryIdentifierTooLong', 'Enter at most {{max}} characters.', {
                              max: RECOVERY_IDENTIFIER_MAX_LENGTH,
                            })
                          : t('validValueRequired', 'A valid value is required')
                      }
                    />
                    <Button
                      type="submit"
                      className={styles.continueButton}
                      renderIcon={(props) => <ArrowRightIcon size={24} {...props} />}
                      disabled={recoveryPending || recoveryCapabilityLoading || !isLoginEnabled}
                      iconDescription={t('requestPasswordRecovery', 'Request password recovery')}
                    >
                      {t('requestPasswordRecovery', 'Request password recovery')}
                    </Button>
                  </div>
                  {recoveryError && (
                    <InlineNotification
                      kind="error"
                      hideCloseButton
                      title={t('passwordRecoveryRequestFailed', 'Could not request password recovery')}
                      subtitle={t('passwordRecoveryTryAgain', 'Try again later or contact the facility administrator.')}
                    />
                  )}
                  {recoverySubmitted && (
                    <InlineNotification
                      className={styles.recoveryNotice}
                      kind="info"
                      lowContrast
                      hideCloseButton
                      title={
                        recoveryEnabled
                          ? t('passwordRecoveryAccepted', 'Recovery request accepted')
                          : t('passwordRecoveryInstructionsTitle', 'Ask an administrator for help')
                      }
                      subtitle={
                        recoveryEnabled
                          ? t(
                              'passwordRecoveryAcceptedHelp',
                              'If the account is eligible and has a registered email, you will receive a recovery link. If it does not arrive, contact the facility administrator.',
                            )
                          : t(
                              'passwordRecoveryInstructions',
                              'Ask the facility administrator to reset the password for {{username}}. Then return here and log in with the new password.',
                              { username: recoveryIdentifier.trim() },
                            )
                      }
                    />
                  )}
                  <Button
                    type="button"
                    kind="ghost"
                    size="sm"
                    className={styles.recoveryBackButton}
                    onClick={returnToLogin}
                    disabled={recoveryPending}
                  >
                    {t('backToLogin', 'Back to log in')}
                  </Button>
                </form>
              )}
            </Tile>
            <div className={styles.partnerSection}>
              <p className={styles.partnerSubtitle}>{t('madeInCollaboration', 'Hecho en colaboración')}</p>
              <div className={styles.partnerLinks}>
                <a href={globalThis.getOpenmrsSpaBase()} rel="noopener noreferrer" aria-label="OpenMRS">
                  <img src={openmrsLogoSrc} alt={t('openmrsLogo', 'OpenMRS logo')} />
                </a>
                <a
                  href="https://sanjosedelamazonas.org/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Santa Clotilde"
                >
                  <img src={santaClotildeLogoSrc} alt={t('santaClotildeLogo', 'Logo de Santa Clotilde')} />
                </a>
                <a
                  className={styles.pucpLogoLink}
                  href="https://inform.pucp.edu.pe/santaclotilde/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="PUCP"
                >
                  <img src={pucpLogoSrc} alt={t('pucpLogo', 'Logo de la PUCP')} />
                </a>
              </div>
              {buildInfo.version ? (
                <p className={styles.frontendVersion} title={buildInfo.gitSha || undefined}>
                  {t('frontendVersion', 'v{{version}}', {
                    version: buildInfo.version,
                  })}
                  {buildInfo.gitSha ? ` · ${buildInfo.gitSha.slice(0, 7)}` : ''}
                </p>
              ) : null}
            </div>
          </div>
        </main>
      </div>
    );
  }
  return null;
};

export default Login;
