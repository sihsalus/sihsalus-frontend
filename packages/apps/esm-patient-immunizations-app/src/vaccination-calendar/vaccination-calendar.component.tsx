import {
  DataTableSkeleton,
  Search,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';
import { ErrorState, formatDate, PageHeader, PageHeaderContent, useConfig } from '@openmrs/esm-framework';
import { modulePrivileges, RequireModulePrivilege } from '@sihsalus/esm-rbac';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ImmunizationConfigObject } from '../config-schema';
import { useImmunizationsConceptSet } from '../hooks/useImmunizationsConceptSet';
import { useActiveCalendar } from './vaccination-calendar.resource';
import styles from './vaccination-calendar.scss';
import VaccinationCalendarIllustration from './vaccination-calendar-illustration.component';

const comparable = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/**
 * The calendar that the chart of every patient uses, from the same source. It is only shown: the norm decides it, and
 * the grid that used to edit it kept neither the age limits nor the numbers of the boosters.
 */
const VaccinationCalendarContent = () => {
  const { t } = useTranslation();
  const config = useConfig<ImmunizationConfigObject>();
  const { error, immunizationsConceptSet, isLoading } = useImmunizationsConceptSet(config);
  const calendar = useActiveCalendar(config);
  const [searchTerm, setSearchTerm] = useState('');
  const title = t('vaccinationCalendar', 'Vaccination calendar');
  const names = new Map(immunizationsConceptSet.answers.map(({ display, uuid }) => [uuid, display]));

  const vaccines = calendar.sequenceDefinitions.map(({ sequences, vaccineConceptUuid }) => ({
    doses: sequences.map(({ minsaLabel, sequenceLabel, sequenceNumber }) => ({
      label: sequenceLabel,
      number: sequenceNumber,
      when: minsaLabel ?? '',
    })),
    name: names.get(vaccineConceptUuid) ?? t('vaccineNotInCatalog', 'Not in the catalog of vaccines'),
    uuid: vaccineConceptUuid,
  }));
  const wanted = comparable(searchTerm.trim());
  const found = vaccines.filter(({ doses, name }) =>
    comparable([name, ...doses.flatMap(({ label, when }) => [label, when])].join(' ')).includes(wanted),
  );

  return (
    <main className={styles.container}>
      <PageHeader>
        <PageHeaderContent illustration={<VaccinationCalendarIllustration />} title={title} />
      </PageHeader>
      <div className={styles.content}>
        <div className={styles.about}>
          {config.minsaReference && (
            <p className={styles.norm}>
              {config.minsaReference.nts} ({config.minsaReference.approvedBy})
            </p>
          )}
          <p>
            {calendar.publishedVersion
              ? t('publishedCalendar', 'Calendar published by this facility on {{date}}, version {{version}}.', {
                  date: formatDate(new Date(calendar.publishedVersion.updatedAt)),
                  interpolation: { escapeValue: false },
                  version: calendar.publishedVersion.version,
                })
              : t(
                  'vaccinationCalendarExplanation',
                  'This is the national calendar that the chart of each patient uses. It comes with the system and is updated when the norm changes.',
                )}
          </p>
        </div>

        {error ? (
          <ErrorState error={error} headerTitle={title} />
        ) : isLoading || calendar.isLoading ? (
          <DataTableSkeleton columnCount={2} showHeader={false} showToolbar={false} />
        ) : (
          <>
            <Search
              labelText={t('searchVaccineOrAge', 'Search by vaccine or age')}
              onChange={(event) => setSearchTerm(event.target.value)}
              onClear={() => setSearchTerm('')}
              placeholder={t('searchVaccineOrAge', 'Search by vaccine or age')}
              size="lg"
              value={searchTerm}
            />
            <TableContainer>
              <Table aria-label={title}>
                <TableHead>
                  <TableRow>
                    <TableHeader>{t('vaccine', 'Vaccine')}</TableHeader>
                    <TableHeader>{t('doses', 'Doses')}</TableHeader>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {found.map(({ doses, name, uuid }) => (
                    <TableRow key={uuid}>
                      <TableCell className={styles.vaccine}>{name}</TableCell>
                      <TableCell>
                        <ul className={styles.doses}>
                          {doses.map(({ label, number, when }) => (
                            <li key={number}>
                              <span className={styles.dose}>{label}</span>
                              {when && <span>{when}</span>}
                            </li>
                          ))}
                        </ul>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {found.length === 0 && (
                <p className={styles.nothingFound}>{t('noVaccineMatches', 'No vaccine matches the search.')}</p>
              )}
            </TableContainer>
          </>
        )}
      </div>
    </main>
  );
};

const VaccinationCalendar = () => (
  <RequireModulePrivilege privilege={modulePrivileges.vaccineSchedulingBuilder}>
    <VaccinationCalendarContent />
  </RequireModulePrivilege>
);

export default VaccinationCalendar;
