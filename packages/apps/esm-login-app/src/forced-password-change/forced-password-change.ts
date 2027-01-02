import { type Session } from '@openmrs/esm-framework';

import { type ConfigSchema } from '../config-schema';

const forcedPasswordSafeSpaPath = 'login/forced-password';

type AuthenticationProvider = ConfigSchema['provider']['type'];

/**
 * Mirrors OpenMRS' Boolean.parseBoolean handling for the forcePassword user
 * property. A defensive boolean value is also accepted because some session
 * adapters normalize REST properties before exposing them to the frontend.
 */
export function isForcePasswordValue(value: unknown): boolean {
  return value === true || (typeof value === 'string' && value.toLowerCase() === 'true');
}

export function requiresForcedPasswordChange(
  session: Pick<Session, 'authenticated' | 'user'>,
  providerType: AuthenticationProvider,
): boolean {
  if (!session.authenticated || providerType === 'oauth2') {
    return false;
  }

  const userProperties = session.user?.userProperties as Record<string, unknown> | null | undefined;
  return isForcePasswordValue(userProperties?.forcePassword);
}

export function getForcedPasswordSafeSpaUrl(spaBase = globalThis.getOpenmrsSpaBase()): string {
  return `${spaBase.replace(/\/+$/, '')}/${forcedPasswordSafeSpaPath}`;
}

export function isForcedPasswordSafeSpaRoute(
  pathname = globalThis.location.pathname,
  spaBase = globalThis.getOpenmrsSpaBase(),
): boolean {
  return pathname.replace(/\/+$/, '') === getForcedPasswordSafeSpaUrl(spaBase);
}

export function isForcedPasswordLogoutSpaRoute(pathname: string, spaBase = globalThis.getOpenmrsSpaBase()): boolean {
  return pathname.replace(/\/+$/, '') === `${spaBase.replace(/\/+$/, '')}/logout`;
}
