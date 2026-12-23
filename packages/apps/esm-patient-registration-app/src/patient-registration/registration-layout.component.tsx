import { Link } from '@carbon/react';
import { CheckmarkOutline, CircleDash } from '@carbon/react/icons';
import { isDesktop, PageHeader, PageHeaderContent, RegistrationPictogram, useLayoutType } from '@openmrs/esm-framework';
import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { moduleName } from '../constants';
import styles from './patient-registration.scss';
import { type SectionProgress, useRegistrationProgress } from './registration-progress.component';

interface RegistrationLayoutProps {
  title: string;
  sections: Array<{ id: string; label: string }>;
  onSectionSelect: (id: string) => void;
  actions: ReactNode;
  auxiliary?: ReactNode;
  children: ReactNode;
}

function SectionStatus({ progress }: { progress: SectionProgress }) {
  const { t } = useTranslation(moduleName);

  return (
    <span className={styles.sectionStatus}>
      {progress.pending
        ? t('pendingFields', '{{count}} fields missing', { count: progress.pending })
        : progress.isRequired
          ? t('sectionComplete', 'Complete')
          : t('optionalSection', 'Optional')}
    </span>
  );
}

export function RegistrationLayout({
  title,
  sections,
  onSectionSelect,
  actions,
  auxiliary,
  children,
}: RegistrationLayoutProps) {
  const { t } = useTranslation(moduleName);
  const isDesktopLayout = isDesktop(useLayoutType());
  const progress = useRegistrationProgress();

  return (
    <>
      <PageHeader className={styles.registrationHeader}>
        <PageHeaderContent
          title={
            <span role="heading" aria-level={1}>
              {title}
            </span>
          }
          illustration={<RegistrationPictogram />}
        />
      </PageHeader>
      <div className={styles.formContainer}>
        <div className={styles.sidebar}>
          <div className={styles.stickyColumn}>
            {auxiliary}
            {isDesktopLayout && <div className={styles.actionPanel}>{actions}</div>}
            <nav className={styles.sectionNav} aria-label={t('jumpTo', 'Jump to')}>
              <p className={styles.label01}>{t('jumpTo', 'Jump to')}</p>
              <ul className={styles.sectionList}>
                {sections.map((section) => {
                  const sectionProgress = progress?.sections[section.id];
                  const isComplete = sectionProgress?.isRequired && !sectionProgress.pending;

                  return (
                    <li key={section.id}>
                      <Link
                        className={styles.sectionLink}
                        href={`#${section.id}`}
                        onClick={(event) => {
                          event.preventDefault();
                          onSectionSelect(section.id);
                        }}
                      >
                        {isComplete ? (
                          <CheckmarkOutline className={styles.completeIcon} size={16} aria-hidden />
                        ) : sectionProgress ? (
                          <CircleDash size={16} aria-hidden />
                        ) : null}
                        <span>
                          {section.label} {sectionProgress ? <SectionStatus progress={sectionProgress} /> : null}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </div>
        </div>
        <div className={styles.infoGrid}>{children}</div>
      </div>
      {!isDesktopLayout && <div className={styles.bottomActionPanel}>{actions}</div>}
    </>
  );
}
