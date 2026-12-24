import {
  Button,
  ContentSwitcher,
  DataTableSkeleton,
  InlineLoading,
  InlineNotification,
  Layer,
  Search,
  Select,
  SelectItem,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
  Tile,
} from '@carbon/react';
import { AirlineManageGates } from '@carbon/react/icons';
import {
  Assessment1Pictogram,
  ConfigurableLink,
  EmptyCardIllustration,
  ErrorState,
  ExtensionSlot,
  formatDate,
  navigate,
  PageHeader,
  PageHeaderContent,
  showModal,
  TablePagination,
  usePagination,
} from '@openmrs/esm-framework';
import { modulePrivileges, RequireModulePrivilege, RequirePrivilege } from '@sihsalus/esm-rbac';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { counterReferralPrivilege, outpatientChartPrivilege, referPrivilege } from './constants';
import { isAnswered, useReferrals } from './referrals.resource';
import styles from './referrals.scss';
import type { Referral } from './types';

type View = 'pending' | 'answered' | 'all';

const views: Array<View> = ['pending', 'answered', 'all'];
const pageSizes = [10, 20, 50, 100];

function daysAgo(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
}

function normalize(value: string | null) {
  return (value ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase();
}

/** The referral sheet needs the patient's visit, so it lives in the outpatient page of the chart. */
function chartUrl(patientUuid: string) {
  return `${globalThis.getOpenmrsSpaBase()}patient/${patientUuid}/chart/consulta-externa?tab=referral`;
}

/** The referral unit reads the list without access to the chart, so the name is a link only for clinicians. */
const PatientName: React.FC<{ referral: Referral }> = ({ referral }) => {
  const { t } = useTranslation();
  const name = referral.patientName ?? t('unknownPatient', 'Unknown patient');

  return referral.patientUuid ? (
    <RequirePrivilege fallback={name} privilege={outpatientChartPrivilege}>
      <ConfigurableLink to={chartUrl(referral.patientUuid)}>{name}</ConfigurableLink>
    </RequirePrivilege>
  ) : (
    name
  );
};

const ReferralsList: React.FC = () => {
  const { t } = useTranslation();
  const [view, setView] = useState<View>('pending');
  const [days, setDays] = useState(90);
  const [search, setSearch] = useState('');
  const [pageSize, setPageSize] = useState(pageSizes[0]);
  const { referrals, isPartial, error, isLoading, isValidating, mutate } = useReferrals(daysAgo(days));

  const visible = useMemo(() => {
    const term = normalize(search.trim());
    return referrals.filter(
      (referral) =>
        (view === 'all' || isAnswered(referral) === (view === 'answered')) &&
        [referral.patientName, referral.patientIdentifier, referral.destination, referral.destinationCode].some(
          (value) => normalize(value).includes(term),
        ),
    );
  }, [referrals, search, view]);
  const { results, goTo, currentPage } = usePagination(visible, pageSize);

  const recordCounterReferral = (referral: Referral) => {
    const dispose = showModal('counter-referral-modal', {
      closeModal: () => dispose(),
      destination: referral.destination,
      encounterUuid: referral.uuid,
      onSaved: mutate,
      patientName: referral.patientName,
    });
  };

  const viewLabels: Record<View, string> = {
    pending: t('pending', 'Pending'),
    answered: t('answered', 'Answered'),
    all: t('allReferrals', 'All'),
  };
  const headers = [
    t('dateReferred', 'Date'),
    t('patient', 'Patient'),
    t('destination', 'Destination'),
    t('specialty', 'Specialty'),
    t('priority', 'Priority'),
    t('reason', 'Reason'),
    t('counterReferral', 'Counter-referral'),
  ];

  return (
    <div className={styles.serviceContainer}>
      <div className={styles.filters}>
        <ContentSwitcher
          aria-label={t('counterReferral', 'Counter-referral')}
          className={styles.views}
          selectedIndex={views.indexOf(view)}
          onChange={({ index }) => {
            setView(views[index ?? 0]);
            goTo(1);
          }}
        >
          {views.map((name) => (
            <Switch key={name} name={name} text={viewLabels[name]} />
          ))}
        </ContentSwitcher>
        <Layer className={styles.filterFields}>
          <Search
            id="referrals-search"
            labelText={t('searchReferrals', 'Search by patient, ID or destination')}
            placeholder={t('searchReferrals', 'Search by patient, ID or destination')}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
              setSearch(event.target.value);
              goTo(1);
            }}
            size="md"
            value={search}
          />
          <Select
            className={styles.period}
            id="referrals-period"
            hideLabel
            labelText={t('period', 'Period')}
            onChange={(event: React.ChangeEvent<HTMLSelectElement>) => {
              setDays(Number(event.target.value));
              goTo(1);
            }}
            size="md"
            value={days}
          >
            <SelectItem text={t('last30Days', 'Last 30 days')} value={30} />
            <SelectItem text={t('last90Days', 'Last 90 days')} value={90} />
            <SelectItem text={t('last12Months', 'Last 12 months')} value={365} />
          </Select>
        </Layer>
      </div>

      {isLoading ? (
        <DataTableSkeleton columnCount={headers.length} showHeader={false} showToolbar={false} />
      ) : error && referrals.length === 0 ? (
        // A failed request is not an empty list: nobody should assume there are no pending referrals.
        <ErrorState error={error} headerTitle={t('referrals', 'Referrals')} />
      ) : (
        <>
          {error ? (
            <InlineNotification
              hideCloseButton
              kind="warning"
              lowContrast
              title={t('referralsLoadError', 'Referrals could not be updated. The list may be out of date.')}
            />
          ) : null}
          {isPartial ? (
            <InlineNotification
              hideCloseButton
              kind="info"
              lowContrast
              title={t('partialList', 'Only the {{count}} most recent referrals are shown. Choose a shorter period.', {
                count: referrals.length,
              })}
            />
          ) : null}
          {visible.length === 0 ? (
            <div className={styles.emptyState}>
              <EmptyCardIllustration />
              <p>
                {search.trim()
                  ? t('noReferralMatches', 'No referral matches the search')
                  : t('noReferralsToDisplay', 'There are no referrals to display')}
              </p>
            </div>
          ) : (
            <>
              <TableContainer>
                <Table aria-label={t('referralsAndCounterReferrals', 'Referrals and counter-referrals')}>
                  <TableHead>
                    <TableRow>
                      {headers.map((header) => (
                        <TableHeader key={header}>{header}</TableHeader>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {results.map((referral) => (
                      <TableRow key={referral.uuid}>
                        <TableCell className={styles.date}>
                          {referral.date ? formatDate(new Date(referral.date)) : '—'}
                        </TableCell>
                        <TableCell className={styles.name}>
                          <PatientName referral={referral} />
                          <span className={styles.secondary}>{referral.patientIdentifier}</span>
                        </TableCell>
                        <TableCell className={styles.name}>
                          {referral.destination ?? '—'}
                          <span className={styles.secondary}>{referral.destinationCode}</span>
                        </TableCell>
                        <TableCell>{referral.specialty ?? '—'}</TableCell>
                        <TableCell>{referral.type ?? '—'}</TableCell>
                        <TableCell className={styles.longText}>{referral.reason ?? '—'}</TableCell>
                        <TableCell className={styles.longText}>
                          {isAnswered(referral) ? (
                            <>
                              {referral.counterReferralCondition ? (
                                <Tag size="sm">{referral.counterReferralCondition}</Tag>
                              ) : null}
                              <span className={styles.secondary}>{referral.counterReferralResponse}</span>
                            </>
                          ) : (
                            <RequirePrivilege fallback="—" privilege={counterReferralPrivilege}>
                              <Button kind="ghost" onClick={() => recordCounterReferral(referral)} size="sm">
                                {t('recordCounterReferral', 'Record counter-referral')}
                              </Button>
                            </RequirePrivilege>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              <TablePagination
                onChange={({ page, pageSize: newPageSize }) => {
                  setPageSize(newPageSize);
                  goTo(newPageSize === pageSize ? page : 1);
                }}
                page={currentPage}
                pageSize={pageSize}
                pageSizes={pageSizes}
                totalItems={visible.length}
              />
            </>
          )}
          {isValidating ? <InlineLoading className={styles.updating} /> : null}
        </>
      )}
    </div>
  );
};

const ReferralsRoot: React.FC = () => {
  const { t } = useTranslation();
  const [isChoosingPatient, setIsChoosingPatient] = useState(false);

  return (
    <RequireModulePrivilege privilege={modulePrivileges.referrals}>
      <main className={styles.page}>
        <PageHeader>
          <PageHeaderContent
            title={t('referralsAndCounterReferrals', 'Referrals and counter-referrals')}
            illustration={<Assessment1Pictogram />}
          />
          <RequirePrivilege hideUnauthorized privilege={referPrivilege}>
            <Button
              aria-expanded={isChoosingPatient}
              kind={isChoosingPatient ? 'secondary' : 'primary'}
              onClick={() => setIsChoosingPatient((current) => !current)}
              renderIcon={isChoosingPatient ? undefined : AirlineManageGates}
            >
              {isChoosingPatient ? t('cancel', 'Cancel') : t('referPatient', 'Refer patient')}
            </Button>
          </RequirePrivilege>
        </PageHeader>
        <section className={styles.content}>
          {isChoosingPatient ? (
            <Tile className={styles.patientSearch}>
              <p>{t('referPatientHelp', 'Find the patient to open the referral sheet in their chart.')}</p>
              <ExtensionSlot
                name="patient-search-bar-slot"
                state={{
                  selectPatientAction: (patientUuid: string) => navigate({ to: chartUrl(patientUuid) }),
                  buttonProps: { kind: 'secondary' },
                }}
              />
            </Tile>
          ) : null}
          <ReferralsList />
        </section>
      </main>
    </RequireModulePrivilege>
  );
};

export default ReferralsRoot;
