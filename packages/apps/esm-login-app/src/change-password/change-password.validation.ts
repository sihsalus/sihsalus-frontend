import { z } from 'zod';

type Translate = (key: string, defaultValue: string) => string;

const passwordRequirementsPattern = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
// The server rewrites these characters in everything it receives, except when somebody logs in (LegacyUI's XSSFilter):
// a password with any of them would be saved as a different one, and its owner could not log in again.
const rewrittenCharacters = /[&<>]/;
export const INCORRECT_OLD_PASSWORD_ERROR_CODE = 'INCORRECT_OLD_PASSWORD';

export function getPasswordRequirements(t: Translate) {
  return t(
    'passwordRequirements',
    'Use at least 8 characters, including an uppercase letter, a lowercase letter, and a digit',
  );
}

export function hasRewrittenCharacters(password: string) {
  return rewrittenCharacters.test(password);
}

export function getPasswordCharacters(t: Translate) {
  return t('passwordCharacters', 'The password cannot contain &, < or >');
}

export function createChangePasswordFormSchema(t: Translate) {
  const oldPasswordRequired = t('oldPasswordRequired', 'Enter your current password');
  const newPasswordRequired = t('newPasswordRequired', 'Enter a new password');
  const passwordConfirmationRequired = t('passwordConfirmationRequired', 'Confirm your new password');

  return z
    .object({
      oldPassword: z
        .string({ error: (issue) => (issue.input === undefined ? oldPasswordRequired : undefined) })
        .min(1, oldPasswordRequired),
      newPassword: z
        .string({ error: (issue) => (issue.input === undefined ? newPasswordRequired : undefined) })
        .min(1, newPasswordRequired)
        .regex(passwordRequirementsPattern, getPasswordRequirements(t))
        .refine((password) => !hasRewrittenCharacters(password), getPasswordCharacters(t)),
      passwordConfirmation: z
        .string({ error: (issue) => (issue.input === undefined ? passwordConfirmationRequired : undefined) })
        .min(1, passwordConfirmationRequired),
    })
    .refine((data) => data.newPassword === data.passwordConfirmation, {
      message: t('passwordsDoNotMatch', 'Passwords do not match'),
      path: ['passwordConfirmation'],
    });
}

export type ChangePasswordFormData = z.infer<ReturnType<typeof createChangePasswordFormSchema>>;

type ChangePasswordError = {
  message?: unknown;
  responseBody?: {
    message?: unknown;
    error?: {
      code?: unknown;
      message?: unknown;
    };
  };
};

export function normalizeChangePasswordError(error: unknown) {
  const typedError = error as ChangePasswordError;
  const backendError = [
    typedError?.message,
    typedError?.responseBody?.message,
    typedError?.responseBody?.error?.code,
    typedError?.responseBody?.error?.message,
  ]
    .filter((value): value is string => typeof value === 'string')
    .join(' ')
    .toLowerCase();

  const isIncorrectOldPassword =
    backendError.includes('old.password.not.correct') ||
    backendError.includes('old password is not correct') ||
    backendError.includes('incorrect old password') ||
    backendError.includes('old password is incorrect');

  if (isIncorrectOldPassword) {
    return {
      cause: error,
      code: INCORRECT_OLD_PASSWORD_ERROR_CODE,
    };
  }

  return error;
}
