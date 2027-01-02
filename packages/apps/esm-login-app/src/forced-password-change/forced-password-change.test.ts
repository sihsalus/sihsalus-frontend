import {
  getForcedPasswordSafeSpaUrl,
  isForcedPasswordLogoutSpaRoute,
  isForcedPasswordSafeSpaRoute,
  isForcePasswordValue,
  requiresForcedPasswordChange,
} from './forced-password-change';

function sessionWithForcePassword(value: unknown, authenticated = true) {
  return {
    authenticated,
    user: {
      userProperties: value === undefined ? {} : { forcePassword: value },
    },
  } as never;
}

describe('forced password change contract', () => {
  it.each([true, 'true', 'TRUE'])('accepts the OpenMRS true value %j', (value) => {
    expect(isForcePasswordValue(value)).toBe(true);
    expect(requiresForcedPasswordChange(sessionWithForcePassword(value), 'basic')).toBe(true);
  });

  it.each([false, 'false', ' TRUE ', '1', undefined, null])('rejects the non-OpenMRS true value %j', (value) => {
    expect(isForcePasswordValue(value)).toBe(false);
    expect(requiresForcedPasswordChange(sessionWithForcePassword(value), 'basic')).toBe(false);
  });

  it('requires an authenticated basic-provider session', () => {
    expect(requiresForcedPasswordChange(sessionWithForcePassword('true', false), 'basic')).toBe(false);
    expect(requiresForcedPasswordChange(sessionWithForcePassword('true'), 'oauth2')).toBe(false);
    expect(requiresForcedPasswordChange(sessionWithForcePassword('true'), 'custom')).toBe(true);
  });

  it('uses an isolated SPA route', () => {
    expect(getForcedPasswordSafeSpaUrl('/openmrs/spa/')).toBe('/openmrs/spa/login/forced-password');
    expect(isForcedPasswordSafeSpaRoute('/openmrs/spa/login/forced-password/', '/openmrs/spa/')).toBe(true);
    expect(isForcedPasswordSafeSpaRoute('/openmrs/spa/patient/synthetic/chart', '/openmrs/spa/')).toBe(false);
    expect(isForcedPasswordLogoutSpaRoute('/openmrs/spa/logout/', '/openmrs/spa/')).toBe(true);
  });
});
