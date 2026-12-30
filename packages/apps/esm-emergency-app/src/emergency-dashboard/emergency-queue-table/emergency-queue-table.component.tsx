import {
  Button,
  ContentSwitcher,
  DataTableSkeleton,
  InlineNotification,
  Search,
  Select,
  SelectItem,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';
import { Reset } from '@carbon/react/icons';
import {
  ErrorState,
  isDesktop,
  TablePagination,
  useConfig,
  useLayoutType,
  usePagination,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import React, { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type Config } from '../../config-schema';
import { emergencyEditPrivilege } from '../../constants';
import { useNow } from '../../hooks/useNow';
import { usePriorityDisplay } from '../../hooks/usePriorityDisplay';
import { useStageLabels } from '../../hooks/useStageLabels';
import {
  type EmergencyQueueEntry,
  type EmergencyQueueFilters,
  useEmergencyQueueEntries,
} from '../../resources/emergency.resource';
import { showRemovalModal } from '../../utils/queue-entry-modal';
import { matchesSearch } from '../../utils/search';
import { getStage, isBeforeAttention, type Stage } from '../../utils/stage';
import { getMinutesInEmergency, sortByUrgency } from '../../utils/waiting-time';
import { useEmergencyQueueColumns } from './emergency-queue-columns.resource';
import { getQueueEntryIdentificationStatus } from './emergency-queue-identity.utils';
import styles from './emergency-queue-table.scss';

const stagesByTab = {
  all: ['waitingTriage', 'inTriage', 'waitingAttention', 'inAttention'],
  triage: ['waitingTriage', 'inTriage'],
  attention: ['waitingAttention', 'inAttention'],
} satisfies Record<string, Array<Stage>>;
type Tab = keyof typeof stagesByTab;

const noCriteria = { identification: '', priority: '', provider: '', stage: '', time: '' };
type Criterion = keyof typeof noCriteria;

const pageSizes = [20, 50, 100];

interface EmergencyQueueTableProps {
  filters?: EmergencyQueueFilters;
}

/** Everybody who is in the emergency service, the most urgent first, with the next step for each one. */
const EmergencyQueueTable: React.FC<EmergencyQueueTableProps> = ({ filters }) => {
  const { t } = useTranslation();
  const config = useConfig<Config>();
  const isTouch = !isDesktop(useLayoutType());
  const canEdit = userHasAccess(emergencyEditPrivilege, useSession()?.user);
  const now = useNow();
  const stageLabels = useStageLabels();
  const getPriorityDisplay = usePriorityDisplay();
  const { error, queueEntries } = useEmergencyQueueEntries(filters);

  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [tab, setTab] = useState<Tab>('all');
  const [search, setSearch] = useState('');
  const [criteria, setCriteria] = useState(noCriteria);
  const [clearings, setClearings] = useState(0);
  const [pageSize, setPageSize] = useState(pageSizes[0]);

  // They follow the limits of the standard: 10 and 20 minutes to be attended, and a stay of 12 hours.
  const timeRanges = [
    { value: 'under10', label: t('under10Min', 'Menos de 10 min'), from: 0, to: 10 },
    { value: '10to20', label: t('10to20Min', 'De 10 a 20 min'), from: 10, to: 20 },
    { value: '20to120', label: t('20to120Min', 'De 20 min a 2 h'), from: 20, to: 120 },
    { value: '2to12h', label: t('2to12Hours', 'De 2 a 12 h'), from: 120, to: 720 },
    { value: 'over12h', label: t('over12Hours', 'Más de 12 h'), from: 720, to: Infinity },
  ];
  const describe = (patient: EmergencyQueueEntry): Record<Criterion, string> => {
    const minutes = getMinutesInEmergency(patient, config, now);
    return {
      identification: getQueueEntryIdentificationStatus(patient, config.patientRegistration),
      priority: getPriorityDisplay(patient).label,
      provider: patient.providerWaitingFor?.display ?? '',
      stage: getStage(patient, config),
      time: timeRanges.find(({ from, to }) => minutes >= from && minutes < to)?.value ?? '',
    };
  };

  const patients = sortByUrgency(queueEntries ?? [], config).map((queueEntry) => ({
    queueEntry,
    values: describe(queueEntry),
  }));
  const patientsByTab = {
    all: patients,
    triage: patients.filter(({ queueEntry }) => isBeforeAttention(queueEntry, config)),
    attention: patients.filter(({ queueEntry }) => !isBeforeAttention(queueEntry, config)),
  };
  /** What the patients of the list have, and the chosen one even if nobody has it any more. */
  const getOptions = (criterion: Criterion) =>
    [...new Set([...patientsByTab[tab].map(({ values }) => values[criterion]), criteria[criterion]])]
      .filter(Boolean)
      .map((value) => ({ label: value, value }));
  const providerOptions = getOptions('provider');

  // This service assigns nobody: a provider comes only with whoever arrives from another queue.
  const columns = useEmergencyQueueColumns().filter(({ key }) => key !== 'provider' || providerOptions.length > 0);

  const matchingPatients = patientsByTab[tab]
    .filter(
      ({ queueEntry, values }) =>
        Object.entries(criteria).every(([criterion, value]) => !value || values[criterion] === value) &&
        matchesSearch(
          columns.map(({ getSearchableText }) => getSearchableText?.(queueEntry) ?? '').join(' '),
          search.trim(),
        ),
    )
    .map(({ queueEntry }) => queueEntry);
  const hasCriteria = Boolean(search.trim()) || Object.values(criteria).some(Boolean);

  const { currentPage, goTo, paginated, results, totalPages } = usePagination(matchingPatients, pageSize);
  useEffect(() => {
    if (currentPage > totalPages) goTo(totalPages);
  }, [currentPage, goTo, totalPages]);

  const getFilterProps = (criterion: Criterion) => ({
    onChange: (value: string) => {
      setCriteria((current) => ({ ...current, [criterion]: value }));
      goTo(1);
    },
    value: criteria[criterion],
  });
  const clearCriteria = () => {
    setSearch('');
    setCriteria(noCriteria);
    setClearings((times) => times + 1);
    goTo(1);
    // The button disappears.
    titleRef.current?.focus();
  };

  if (!queueEntries) {
    return error ? (
      <ErrorState error={error} headerTitle={t('patients', 'Pacientes')} />
    ) : (
      <DataTableSkeleton columnCount={6} role="progressbar" showHeader={false} showToolbar={false} />
    );
  }

  const size = isTouch ? 'lg' : 'md';
  return (
    <div className={styles.card}>
      <div className={styles.header}>
        <h2 className={styles.title} id={titleId} ref={titleRef} tabIndex={-1}>
          {t('patients', 'Pacientes')}
        </h2>
        {hasCriteria && (
          <Button kind="ghost" onClick={clearCriteria} renderIcon={Reset} size={size}>
            {t('clearFilters', 'Limpiar filtros')}
          </Button>
        )}
        <ContentSwitcher
          aria-label={t('stage', 'Etapa')}
          className={styles.tabs}
          onChange={({ name }) => {
            setTab(name as Tab);
            setCriteria((current) => ({ ...current, stage: '' }));
            goTo(1);
          }}
          selectedIndex={Object.keys(stagesByTab).indexOf(tab)}
          size={size}
        >
          <Switch name="all">{`${t('all', 'Todos')} (${patientsByTab.all.length})`}</Switch>
          <Switch name="triage">{`${t('triage', 'Triaje')} (${patientsByTab.triage.length})`}</Switch>
          <Switch name="attention">{`${t('attention', 'Atención')} (${patientsByTab.attention.length})`}</Switch>
        </ContentSwitcher>
      </div>

      {/* Carbon keeps the last chosen option as the tooltip of a list, unless the list is created again. */}
      <div className={styles.filters} key={clearings}>
        <Search
          className={styles.search}
          closeButtonLabelText={t('clearSearch', 'Limpiar')}
          labelText={t('searchThisList', 'Buscar en esta lista')}
          onChange={(event) => {
            setSearch(event.target.value);
            goTo(1);
          }}
          placeholder={t('enterNameIdOrDni', 'Nombre, HCE o documento')}
          size={size}
          value={search}
        />
        <div className={styles.lists}>
          <Filter
            {...getFilterProps('stage')}
            label={t('status', 'Estado')}
            options={stagesByTab[tab].map((stage) => ({ label: stageLabels[stage], value: stage }))}
            size={size}
          />
          <Filter
            {...getFilterProps('priority')}
            label={t('priority', 'Prioridad')}
            options={getOptions('priority')}
            size={size}
          />
          {providerOptions.length > 0 && (
            <Filter
              {...getFilterProps('provider')}
              label={t('provider', 'Personal de salud')}
              options={providerOptions}
              size={size}
            />
          )}
          <Filter
            {...getFilterProps('identification')}
            label={t('identification', 'Identificación')}
            options={getOptions('identification')}
            size={size}
          />
          <Filter
            {...getFilterProps('time')}
            label={t('timeInEmergency', 'Tiempo en emergencia')}
            options={timeRanges}
            size={size}
          />
        </div>
      </div>

      {error && (
        <InlineNotification
          className={styles.outdated}
          hideCloseButton
          kind="warning"
          lowContrast
          title={t('listOutdated', 'No se pudo actualizar la lista. Puede estar desactualizada.')}
        />
      )}

      {results.length > 0 ? (
        <div
          aria-labelledby={titleId}
          className={styles.tableScroll}
          role="region"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need to scroll all queue columns.
          tabIndex={0}
        >
          <Table
            aria-labelledby={titleId}
            className={styles.table}
            overflowMenuOnHover={false}
            size={isTouch ? 'lg' : 'sm'}
            useZebraStyles
          >
            <TableHead>
              <TableRow>
                {columns.map(({ header, key }) => (
                  <TableHeader className={getColumnClass(key)} key={key}>
                    {header}
                  </TableHeader>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {results.map((queueEntry) => (
                <TableRow key={queueEntry.uuid}>
                  {columns.map(({ CellComponent, key }) => (
                    <TableCell className={getColumnClass(key)} key={key}>
                      <CellComponent queueEntry={queueEntry} />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <p className={styles.empty}>
          {hasCriteria
            ? t('noMatchingPatients', 'Ningún paciente coincide con la búsqueda o los filtros.')
            : tab === 'all'
              ? t('noEmergencyPatients', 'No hay pacientes en emergencia.')
              : t('noPatientsInStage', 'No hay pacientes en esta etapa.')}
        </p>
      )}

      {paginated && (
        <TablePagination
          onChange={(change) => {
            setPageSize(change.pageSize);
            goTo(change.pageSize === pageSize ? change.page : 1);
          }}
          page={currentPage}
          pageSize={pageSize}
          pageSizes={pageSizes}
          totalItems={matchingPatients.length}
        />
      )}
      {canEdit && matchingPatients.length > 1 && (
        <Button className={styles.removal} kind="ghost" onClick={() => showRemovalModal(matchingPatients)} size={size}>
          {t('removeShownPatients', 'Retirar de la cola a estos {{count}} pacientes', {
            count: matchingPatients.length,
          })}
        </Button>
      )}
    </div>
  );
};

/** Carbon keeps the menu of each patient in sight only in a column with this class. */
const getColumnClass = (key: string) => (key === 'actions' ? 'cds--table-column-menu' : undefined);

interface FilterProps {
  label: string;
  onChange: (value: string) => void;
  options: Array<{ label: string; value: string }>;
  size: 'md' | 'lg';
  value: string;
}

const Filter: React.FC<FilterProps> = ({ label, onChange, options, size, value }) => {
  const { t } = useTranslation();

  return (
    <Select
      className={styles.filter}
      id={useId()}
      labelText={label}
      onChange={(event) => onChange(event.target.value)}
      size={size}
      value={value}
    >
      <SelectItem text={t('any', 'Cualquiera')} value="" />
      {options.map((option) => (
        <SelectItem key={option.value} text={option.label} value={option.value} />
      ))}
    </Select>
  );
};

export default EmergencyQueueTable;
