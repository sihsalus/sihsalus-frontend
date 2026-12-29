import {
  Button,
  DataTableSkeleton,
  Layer,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tile,
} from '@carbon/react';
import { Add, ChartLineSmooth, Table as TableIcon } from '@carbon/react/icons';
import { formatDatetime, isDesktop, parseDate, useConfig, useLayoutType } from '@openmrs/esm-framework';
import { CardHeader, EmptyDataIllustration, ErrorState } from '@openmrs/esm-patient-common-lib';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ConfigObject } from '../../config-schema';
import { labourDeliveryEditPrivilege } from '../../constants';
import { useMaternalFormIdentifierLauncher } from '../../hooks/useMaternalFormLauncher';
import { usePartograph } from '../../hooks/usePartograph';

import styles from './labour-delivery.scss';
import PartographChart from './partograph-chart';
import { buildPartographRecords, type PartographRecord } from './partograph-utils';

interface PartographyProps {
  patientUuid: string;
}

interface PartographColumn {
  key: string;
  header: string;
  read: (record: PartographRecord) => string | number | undefined;
}

const missingAnswer = '—';

function readBloodPressure({ maternalDiastolicBloodPressure, maternalSystolicBloodPressure }: PartographRecord) {
  return maternalSystolicBloodPressure === undefined && maternalDiastolicBloodPressure === undefined
    ? undefined
    : `${maternalSystolicBloodPressure ?? missingAnswer}/${maternalDiastolicBloodPressure ?? missingAnswer}`;
}

const Partograph: React.FC<PartographyProps> = ({ patientUuid }) => {
  const { t } = useTranslation('@sihsalus/esm-salud-materna-app');
  const { partography } = useConfig<ConfigObject>();
  const partographyConcepts = partography.concepts;
  const descentOfHeadAnswerLabels = partography.descentOfHeadAnswerLabels;
  const layout = useLayoutType();
  const [chartView, setChartView] = useState(false);
  const { encounters, isLoading, error, mutate } = usePartograph(patientUuid);
  const headerTitle = t('partograph', 'Partograph');
  const { launchForm } = useMaternalFormIdentifierLauncher(partography.formUuid, headerTitle, patientUuid);
  const handleAddHistory = () => launchForm('', () => void mutate());

  const partographRecords = useMemo(
    () => buildPartographRecords(encounters, partographyConcepts, descentOfHeadAnswerLabels),
    [descentOfHeadAnswerLabels, encounters, partographyConcepts],
  );

  const columns: PartographColumn[] = [
    {
      key: 'date',
      header: t('dateAndTime', 'Date and time'),
      read: ({ date }: PartographRecord) => formatDatetime(parseDate(date), { noToday: true }),
    },
    { key: 'fetalHeartRate', header: t('fetalHeartRate', 'Fetal heart rate'), read: (record) => record.fetalHeartRate },
    {
      key: 'cervicalDilation',
      header: t('cervicalDilation', 'Cervical dilation (cm)'),
      read: (record) => record.cervicalDilation,
    },
    { key: 'descentOfHead', header: t('descentOfHead', 'Descent of head'), read: (record) => record.descentOfHead },
    {
      key: 'contractionFrequency',
      header: t('contractionFrequency', 'Contractions /10 min'),
      read: (record) => record.contractionFrequency,
    },
    {
      key: 'contractionIntensity',
      header: t('contractionIntensity', 'Intensity'),
      read: (record) => record.contractionIntensity,
    },
    {
      key: 'contractionDuration',
      header: t('contractionDuration', 'Duration (s)'),
      read: (record) => record.contractionDuration,
    },
    { key: 'bloodPressure', header: t('bloodPressure', 'Blood pressure'), read: readBloodPressure },
    { key: 'maternalPulse', header: t('maternalPulse', 'Maternal pulse'), read: (record) => record.maternalPulse },
    {
      key: 'maternalTemperature',
      header: t('temperatureCelsius', 'Temperature (°C)'),
      read: (record) => record.maternalTemperature,
    },
    {
      key: 'maternalRespiratoryRate',
      header: t('respiratoryRate', 'Respiratory rate'),
      read: (record) => record.maternalRespiratoryRate,
    },
    { key: 'urineOutput', header: t('urineOutput', 'Urine output'), read: (record) => record.urineOutput },
    { key: 'fetalDeath', header: t('fetalDeath', 'Fetal death'), read: (record) => record.fetalDeath },
    { key: 'observations', header: t('observations', 'Observations'), read: (record) => record.observations },
  ];
  // What nobody has recorded would only make the table wider.
  const recordedColumns = columns.filter(({ read }) => partographRecords.some((record) => read(record) !== undefined));

  if (isLoading) {
    return <DataTableSkeleton rowCount={5} />;
  }

  if (error) {
    return <ErrorState headerTitle={headerTitle} error={error} />;
  }

  if (partographRecords.length === 0) {
    return (
      <Layer>
        <Tile className={styles.tile}>
          <div className={!isDesktop(layout) ? styles.tabletHeading : styles.desktopHeading}>
            <h4>{headerTitle}</h4>
          </div>
          <EmptyDataIllustration />
          <p className={styles.content}>
            {t('noPartographData', 'No hay datos de partograma para mostrar en esta paciente.')}
          </p>
          <RequirePrivilege privilege={labourDeliveryEditPrivilege} hideUnauthorized>
            <Button onClick={handleAddHistory} renderIcon={Add} kind="ghost">
              {t('recordLabourDetails', 'Registrar datos del trabajo de parto')}
            </Button>
          </RequirePrivilege>
        </Tile>
      </Layer>
    );
  }
  return (
    <div className={styles.widgetCard}>
      <CardHeader title={headerTitle}>
        <div className={styles.vitalsHeaderActionItems}>
          <div className={styles.toggleButtons}>
            <Button
              className={styles.tableViewToggle}
              size="sm"
              kind={chartView ? 'ghost' : 'tertiary'}
              hasIconOnly
              renderIcon={(props) => <TableIcon {...props} size={16} />}
              iconDescription={t('tableView', 'Table view')}
              onClick={() => setChartView(false)}
            />
            <Button
              className={styles.chartViewToggle}
              size="sm"
              kind={chartView ? 'tertiary' : 'ghost'}
              hasIconOnly
              renderIcon={(props) => <ChartLineSmooth {...props} size={16} />}
              iconDescription={t('chartView', 'Chart view')}
              onClick={() => setChartView(true)}
            />
          </div>
          <RequirePrivilege privilege={labourDeliveryEditPrivilege} hideUnauthorized>
            <Button kind="ghost" renderIcon={Add} onClick={handleAddHistory}>
              {t('add', 'Add')}
            </Button>
          </RequirePrivilege>
        </div>
      </CardHeader>
      {chartView ? (
        <PartographChart partographRecords={partographRecords} />
      ) : (
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a wide table has to be scrollable with the keyboard
        <section className={styles.tableArea} aria-label={headerTitle} tabIndex={0}>
          <Table className={styles.partographTable} aria-label={headerTitle} size="sm" useZebraStyles>
            <TableHead>
              <TableRow>
                {recordedColumns.map(({ header, key }) => (
                  <TableHeader key={key}>{header}</TableHeader>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {partographRecords.map((record) => (
                <TableRow key={record.id}>
                  {recordedColumns.map(({ key, read }) => (
                    <TableCell key={key}>{read(record) ?? missingAnswer}</TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      )}
    </div>
  );
};

export default Partograph;
