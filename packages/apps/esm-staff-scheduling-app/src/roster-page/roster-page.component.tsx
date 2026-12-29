import { Button, DataTableSkeleton, IconButton, Layer, Search } from '@carbon/react';
import { Printer, Renew } from '@carbon/react/icons';
import {
  ErrorState,
  getCoreTranslation,
  isDesktop,
  launchWorkspace2,
  showModal,
  showSnackbar,
  useLayoutType,
} from '@openmrs/esm-framework';
import { InlineNotice, ListFilter, matchesSearch, RowButton } from '@openmrs/esm-patient-common-lib';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React, { useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useReactToPrint } from 'react-to-print';
import { rosterEditPrivilege } from '../constants';
import { DamagedNotice } from '../damaged-notice.component';
import { formatMonth, getMonth, toDay } from '../dates';
import { MonthSwitcher } from '../month/month-switcher.component';
import { useMonth } from '../month/use-month';
import { type PersonShiftsProps } from '../person-shifts/person-shifts.workspace';
import { groupByPerson, needsReview, reviewMonth } from '../roster';
import { DamagedRosterError, useMonthShifts, useRooms } from '../roster.resource';
import { type ShiftFormProps } from '../shift-form/shift-form.workspace';
import { PrintableRoster } from './printable-roster.component';
import styles from './roster-page.scss';
import { RosterLegend, type RosterRow, RosterTable } from './roster-table.component';

/** Who works each day of a month, and the way to program, publish and print it. */
const RosterPage: React.FC = () => {
  const { t } = useTranslation();
  const size = isDesktop(useLayoutType()) ? 'md' : 'lg';
  const [month, setMonth] = useMonth();
  const [search, setSearch] = useState('');
  const [chosenPlace, setChosenPlace] = useState('');
  const documentRef = useRef<HTMLDivElement>(null);
  const [printedOn, setPrintedOn] = useState(() => new Date());
  const { data: shifts, error, isLoading, refresh } = useMonthShifts(month);
  const { data: rooms } = useRooms();

  const people = useMemo(
    () =>
      groupByPerson(shifts ?? []).map((person) => ({
        ...person,
        needsReview: needsReview(reviewMonth(person.shifts, month, rooms ?? [])),
      })),
    [month, rooms, shifts],
  );
  const places = Array.from(new Map((shifts ?? []).map((shift) => [shift.locationUuid, shift.locationName])))
    .map(([value, label]) => ({ label, value }))
    .sort((first, second) => first.label.localeCompare(second.label));
  // The place of the previous month may have nobody in this one.
  const place = places.find(({ value }) => value === chosenPlace);

  const rows = people
    .filter(({ name }) => matchesSearch(name, search))
    .map((person) => ({
      ...person,
      shifts: person.shifts.filter(({ locationUuid }) => !place || locationUuid === place.value),
    }))
    .filter((person) => person.shifts.length);
  const drafts = rows.flatMap((person) => person.shifts.filter(({ status }) => status === 'draft'));
  const publishedRows = rows
    .map((person) => ({ ...person, shifts: person.shifts.filter(({ status }) => status === 'published') }))
    .filter((person) => person.shifts.length);
  const title = t('monthRoster', 'Rol del mes');

  const print = useReactToPrint({
    contentRef: documentRef,
    documentTitle: `${title} ${month}`,
    // The sheet is copied right after this, when it already has to say when it was printed.
    onBeforePrint: async () => flushSync(() => setPrintedOn(new Date())),
    onPrintError: () =>
      showSnackbar({
        kind: 'error',
        subtitle: getCoreTranslation('tryAgain'),
        title: t('rosterNotPrinted', 'No se pudo imprimir el rol'),
      }),
  });

  const programShifts = () => {
    const formProps: ShiftFormProps = { month };
    launchWorkspace2('shift-form', formProps);
  };

  const openPerson = ({ name, uuid }: RosterRow) => {
    const personProps: PersonShiftsProps = { month, providerName: name, providerUuid: uuid };
    launchWorkspace2('person-shifts', personProps);
  };

  const askToPublish = () => showModal('publish-roster-modal', { month, onPublished: refresh, shifts: drafts });

  const clear = () => {
    setSearch('');
    setChosenPlace('');
  };

  let content: React.ReactNode;
  if (!shifts && error) {
    // What is damaged has its own notice.
    content = error instanceof DamagedRosterError ? null : <ErrorState error={error} headerTitle={title} />;
  } else if (!shifts) {
    content = (
      <DataTableSkeleton
        aria-label={getCoreTranslation('loading')}
        columnCount={8}
        role="progressbar"
        rowCount={6}
        showHeader={false}
        showToolbar={false}
      />
    );
  } else if (!rows.length) {
    content = (
      <div className={styles.empty}>
        <p>
          {shifts.length
            ? getCoreTranslation('nothingMatches')
            : t('noShifts', 'Aún no hay turnos programados en este mes.')}
        </p>
        {shifts.length ? (
          <Button kind="ghost" onClick={clear} size={size}>
            {getCoreTranslation('clearFilters')}
          </Button>
        ) : null}
      </div>
    );
  } else {
    content = (
      <>
        {/* The first column stays in sight while the days move under a finger or with the arrows. */}
        {/* biome-ignore lint/a11y/noNoninteractiveTabindex: what moves sideways has to move with the arrows as well. */}
        <div aria-busy={isLoading} aria-label={formatMonth(month)} className={styles.days} role="region" tabIndex={0}>
          <RosterTable
            label={title}
            month={month}
            renderName={(row) => <RowButton onClick={() => openPerson(row)}>{row.name}</RowButton>}
            rows={rows}
          />
        </div>
        <RosterLegend shifts={rows.flatMap((person) => person.shifts)} />
      </>
    );
  }

  return (
    <section aria-label={title} className={styles.page}>
      <Layer>
        <DamagedNotice answer={error} />
        {error && shifts ? (
          <InlineNotice
            subtitle={getCoreTranslation('tryAgain')}
            title={t('rosterNotRefreshed', 'No se pudo actualizar el rol')}
          />
        ) : null}
        {drafts.length && month <= getMonth(toDay(new Date())) ? (
          <InlineNotice
            subtitle={t('publishBefore', 'El rol debe publicarse antes de que empiece el mes.')}
            title={t('lateDrafts', 'Hay turnos sin publicar')}
          />
        ) : null}
        <div className={styles.header}>
          <h2>{title}</h2>
          <div className={styles.month}>
            <MonthSwitcher month={month} onChange={setMonth} />
            <IconButton kind="ghost" label={getCoreTranslation('refresh')} onClick={refresh} size={size}>
              <Renew />
            </IconButton>
          </div>
          <div className={styles.actions}>
            {publishedRows.length ? (
              <Button kind="tertiary" onClick={() => print()} renderIcon={Printer} size={size}>
                {getCoreTranslation('print')}
              </Button>
            ) : null}
            <RequirePrivilege hideUnauthorized privilege={rosterEditPrivilege}>
              {drafts.length ? (
                <Button kind="tertiary" onClick={askToPublish} size={size}>
                  {t('publishDrafts', 'Publicar borradores ({{count}})', { count: drafts.length })}
                </Button>
              ) : null}
              <Button onClick={programShifts} size={size}>
                {t('programShifts', 'Programar turnos')}
              </Button>
            </RequirePrivilege>
          </div>
        </div>
        {shifts?.length ? (
          <div className={styles.toolbar}>
            <Search
              className={styles.search}
              closeButtonLabelText={getCoreTranslation('clearSearch')}
              labelText={t('searchProfessional', 'Buscar profesional')}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('searchProfessional', 'Buscar profesional')}
              size={size}
              value={search}
            />
            <ListFilter
              label={t('room', 'Ambiente')}
              onChange={setChosenPlace}
              options={places}
              value={place?.value ?? ''}
            />
          </div>
        ) : null}
        {content}
      </Layer>
      <div hidden>
        <PrintableRoster
          month={month}
          placeName={place?.label}
          printedOn={printedOn}
          ref={documentRef}
          rows={publishedRows}
        />
      </div>
    </section>
  );
};

export default RosterPage;
