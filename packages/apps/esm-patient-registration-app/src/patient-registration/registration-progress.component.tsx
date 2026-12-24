import { Button } from '@carbon/react';
import { ArrowRight, CheckmarkOutline } from '@carbon/react/icons';
import { type FormikErrors, useFormikContext } from 'formik';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { moduleName } from '../constants';
import styles from './patient-registration.scss';
import type { FormValues } from './patient-registration.types';
import { focusFirstPendingField, getPendingControls } from './registration-form-controls';

const revalidationDelay = 300;
const sectionSelector = '[data-registration-section]';
const requiredControlSelector = '[required], [aria-required="true"]';

export interface SectionProgress {
  pending: number;
  /** Stays true once something was asked for here, so having nothing pending means the section is complete. */
  isRequired: boolean;
}

interface RegistrationProgress {
  pendingCount: number;
  sections: Record<string, SectionProgress>;
}

const RegistrationProgressContext = createContext<RegistrationProgress | null>(null);

export const useRegistrationProgress = () => useContext(RegistrationProgressContext);

function readProgress(errors: FormikErrors<FormValues>, previous: RegistrationProgress | null): RegistrationProgress {
  const pendingControls = getPendingControls(errors);

  return {
    pendingCount: pendingControls.length,
    sections: Object.fromEntries(
      [...document.querySelectorAll<HTMLElement>(sectionSelector)].map((section) => {
        const pending = pendingControls.filter((control) => section.contains(control)).length;
        const isRequired =
          pending > 0 ||
          !!previous?.sections[section.id]?.isRequired ||
          !!section.querySelector(requiredControlSelector);

        return [section.id, { pending, isRequired }];
      }),
    ),
  };
}

/**
 * Tells how much is left to register the patient. It reads the page instead of the configuration:
 * each section owns the controls it shows, whichever fields a site decides to place there.
 */
export function RegistrationProgressProvider({ children, isActive }: { children: ReactNode; isActive: boolean }) {
  const { validateForm, values } = useFormikContext<FormValues>();
  const [progress, setProgress] = useState<RegistrationProgress | null>(null);

  // Formik does not validate fields that are filled together (RENIEC, promotion, address), so it is asked to here.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `values` is what makes the progress change.
  useEffect(() => {
    if (!isActive) {
      return;
    }

    let isCurrent = true;
    const timer = setTimeout(async () => {
      const errors = await validateForm();
      if (isCurrent) {
        setProgress((previous) => readProgress(errors, previous));
      }
    }, revalidationDelay);

    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [isActive, validateForm, values]);

  return <RegistrationProgressContext.Provider value={progress}>{children}</RegistrationProgressContext.Provider>;
}

/** Shortcut to the next missing field, or the confirmation that there is nothing left to fill in. */
export function PendingFieldsSummary({ canSubmit }: { canSubmit: boolean }) {
  const { t } = useTranslation(moduleName);
  const { errors } = useFormikContext<FormValues>();
  const progress = useRegistrationProgress();

  if (progress?.pendingCount) {
    return (
      <Button
        className={styles.pendingFieldsButton}
        kind="ghost"
        size="sm"
        renderIcon={ArrowRight}
        onClick={() => focusFirstPendingField(errors)}
      >
        {t('pendingFields', '{{count}} fields missing', { count: progress.pendingCount })}
      </Button>
    );
  }

  return progress && canSubmit ? (
    <p className={styles.readyToRegister}>
      <CheckmarkOutline size={16} aria-hidden />
      {t('readyToRegister', 'Ready to register')}
    </p>
  ) : null;
}
