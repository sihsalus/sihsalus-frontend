import {
  Button,
  ContentSwitcher,
  InlineLoading,
  InlineNotification,
  Modal,
  NumberInput,
  Select,
  SelectItem,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
  Tile,
} from '@carbon/react';
import { formatDate, getUserFacingErrorMessage, logError, OpenmrsDatePicker, parseDate } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import React, { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { parseEntityId } from '../api/ids';
import type {
  BatchCalcularNowResponse,
  GetResultadosParams,
  Granularity,
  RecalcularAnioResponse,
  SerieRow,
} from '../api/types';
import AppPagination from '../components/AppPagination';
import MetaProgressCard from '../components/MetaProgressCard';
import PageHeading from '../components/PageHeading';
import { indicatorsErrorMessageOptions } from '../features/indicadores/error-handling';
import { notifyError, notifySuccess, useAllIndicadores } from '../features/indicadores/hooks';
import { isBatchTotalFailure } from '../features/resultados/batch-results';
import { useCalcularAhora, useRecalcularAnio, useResultados, useResultadosSeries } from '../features/resultados/hooks';
import { MIN_INDICATOR_YEAR, currentYear, indicatorYearOptions, isSelectableYear } from '../features/resultados/years';
import styles from '../indicators-dashboard.module.scss';

type SummaryState =
  | { kind: 'calcular'; result: BatchCalcularNowResponse }
  | { kind: 'recalcular'; result: RecalcularAnioResponse; anio: number }
  | null;

// Formats in LOCAL time: the date picker yields local-midnight dates and
// toISOString() would shift the day backwards in UTC+ timezones.
const toDateString = (date: Date | null): string | undefined => (date ? dayjs(date).format('YYYY-MM-DD') : undefined);

// Months contained in each rollup period (mensual/trimestral/semestral/anual).
// Shown as "available/total" so a bare number is not left unexplained.
const PERIOD_MONTHS: Record<Granularity, number> = {
  mensual: 1,
  trimestral: 3,
  semestral: 6,
  anual: 12,
};

// A period is made of plain days: only the date part counts, whatever the time zone.
const formatDay = (value: string): string => formatDate(parseDate(value.slice(0, 10)), { noToday: true, time: false });

const ResultadosPage: React.FC = () => {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  // The selected indicator lives in the URL so a card link (e.g. from the
  // panel) can deep-link straight into its results without extra clicks.
  const [searchParams, setSearchParams] = useSearchParams();
  const indicadorIdParam = searchParams.get('indicador') ?? '';
  const indicadorId = parseEntityId(indicadorIdParam);
  const [periodoInicio, setPeriodoInicio] = useState<Date | null>(null);
  const [periodoFin, setPeriodoFin] = useState<Date | null>(null);
  const [granularity, setGranularity] = useState<Granularity>('mensual');
  const [viewMode, setViewMode] = useState<'historical' | 'series'>('series');
  const [isCalcularRunning, setCalcularRunning] = useState(false);
  const [isRecalcularRunning, setRecalcularRunning] = useState(false);
  const [summary, setSummary] = useState<SummaryState>(null);
  const [isCalculateModalOpen, setCalculateModalOpen] = useState(false);
  const [isRecalcModalOpen, setRecalcModalOpen] = useState(false);
  const [recalcAnio, setRecalcAnio] = useState<number>(currentYear());
  const [recalcAnioError, setRecalcAnioError] = useState<string | null>(null);
  const actionLockRef = useRef(false);
  const [pageSize, setPageSize] = useState(10);

  const currentYearValue = currentYear();
  const periodRangeInvalid = Boolean(periodoInicio && periodoFin && periodoInicio > periodoFin);
  const yearParam = Number(searchParams.get('anio'));
  const selectedYear = isSelectableYear(yearParam) ? yearParam : currentYearValue;
  const yearOptions = useMemo(() => indicatorYearOptions(), []);

  const selectIndicador = (value: string) => {
    setPage(1);
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) {
          next.set('indicador', value);
        } else {
          next.delete('indicador');
        }
        return next;
      },
      { replace: true },
    );
  };

  const selectYear = (year: number) => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set('anio', String(year));
        return next;
      },
      { replace: true },
    );
  };

  const { data: indicadores } = useAllIndicadores();

  // Historical paginated results. Only fetch when the historical view is
  // active — passing `null` uses SWR's null-key pattern so the fetcher is
  // never invoked in the series view (avoids wasted backend bandwidth/rows).
  const historicalParams = useMemo<GetResultadosParams | null>(
    () =>
      viewMode === 'historical'
        ? {
            page,
            size: pageSize,
            indicador_id: indicadorId ?? undefined,
            periodo_inicio: periodRangeInvalid ? undefined : toDateString(periodoInicio),
            periodo_fin: periodRangeInvalid ? undefined : toDateString(periodoFin),
            include_historicos: true,
          }
        : null,
    [viewMode, page, pageSize, indicadorId, periodRangeInvalid, periodoInicio, periodoFin],
  );

  const {
    data: historicalData,
    isLoading: historicalLoading,
    error: historicalError,
  } = useResultados(historicalParams);

  // Time-series rollup data
  const seriesParams = useMemo(
    () =>
      indicadorId !== null
        ? {
            indicador_id: indicadorId,
            anio: selectedYear,
            granularity,
            include_meta: true,
          }
        : null,
    [indicadorId, granularity, selectedYear],
  );

  const { data: seriesData, isLoading: seriesLoading, error: seriesError } = useResultadosSeries(seriesParams);

  const { calcularAhora } = useCalcularAhora();
  const { recalcularAnio } = useRecalcularAnio();

  const anyActionRunning = isCalcularRunning || isRecalcularRunning;

  const openCalculateModal = () => {
    if (!anyActionRunning) {
      setCalculateModalOpen(true);
    }
  };

  const handleCalcular = async () => {
    if (actionLockRef.current) {
      return;
    }

    actionLockRef.current = true;
    setCalcularRunning(true);
    try {
      const result = await calcularAhora();
      setSummary({ kind: 'calcular', result });
      const failed = result.errores.length;
      if (failed > 0) {
        logError({ errores: result.errores }, 'Indicadores: errores técnicos del cálculo de lote');
      }
      // Classify as total failure when no items succeeded AND there is at
      // least one error AND the backend actually attempted at least one
      // item. This is safer than requiring `failed >= total` because the
      // backend's `total` may exceed the number of reported errors (e.g.
      // it represents attempted recalculations/months).
      const isTotalFailure = isBatchTotalFailure({
        successes: result.calculados,
        errorCount: failed,
        total: result.total,
      });
      const baseMessage = t('indicatorsCalculated', '{{count}} indicadores calculados', {
        count: result.calculados,
      });
      if (isTotalFailure) {
        notifyError(`${baseMessage} (${t('recalcPartialErrors', '{{count}} con error', { count: failed })})`);
      } else if (failed > 0) {
        notifySuccess(`${baseMessage} (${t('recalcPartialErrors', '{{count}} con error', { count: failed })})`);
      } else {
        notifySuccess(baseMessage);
      }
    } catch (calculationError) {
      notifyError(
        getUserFacingErrorMessage(
          calculationError,
          t('calculateFailed', 'No se pudieron calcular los indicadores.'),
          indicatorsErrorMessageOptions(t),
        ),
      );
    } finally {
      setCalcularRunning(false);
      actionLockRef.current = false;
      setCalculateModalOpen(false);
    }
  };

  const validateAnio = (value: number): string | null => {
    if (!Number.isInteger(value)) {
      return t('recalcAnioInvalid', 'El año debe ser un número entero.');
    }
    if (value > currentYear()) {
      return t('recalcAnioFuture', 'El año no puede ser futuro.');
    }
    if (value < MIN_INDICATOR_YEAR) {
      return t('recalcAnioTooOld', 'El año debe ser mayor o igual a {{minYear}}.', { minYear: MIN_INDICATOR_YEAR });
    }
    return null;
  };

  const openRecalcularModal = () => {
    setRecalcAnio(currentYear());
    setRecalcAnioError(null);
    setRecalcModalOpen(true);
  };

  const handleRecalcularConfirm = async () => {
    if (actionLockRef.current) {
      return;
    }

    const validationError = validateAnio(recalcAnio);
    if (validationError) {
      setRecalcAnioError(validationError);
      return;
    }
    setRecalcAnioError(null);
    actionLockRef.current = true;
    setRecalcularRunning(true);
    try {
      const payload = indicadorId !== null ? { anio: recalcAnio, indicador_id: indicadorId } : { anio: recalcAnio };
      const result = await recalcularAnio(payload);
      setSummary({ kind: 'recalcular', result, anio: recalcAnio });
      setRecalcModalOpen(false);
      const failed = result.errores.length;
      if (failed > 0) {
        logError({ errores: result.errores }, 'Indicadores: errores técnicos del recálculo anual');
      }
      // Classify as total failure when no items were recalculated AND there
      // is at least one error AND the backend attempted at least one item.
      // Safer than `failed >= total` because the backend's `total` may be
      // greater than the reported `errores.length` for the annual batch
      // (e.g. total = attempted months/indicators combinations).
      const isTotalFailure = isBatchTotalFailure({
        successes: result.recalculados,
        errorCount: failed,
        total: result.total,
      });
      const baseMessage = t('recalcDone', '{{count}} resultados recalculados para el año {{anio}}', {
        count: result.recalculados,
        anio: recalcAnio,
      });
      if (isTotalFailure) {
        notifyError(`${baseMessage} (${t('recalcPartialErrors', '{{count}} con error', { count: failed })})`);
      } else if (failed > 0) {
        notifySuccess(`${baseMessage} (${t('recalcPartialErrors', '{{count}} con error', { count: failed })})`);
      } else {
        notifySuccess(baseMessage);
      }
    } catch (recalcError) {
      notifyError(
        getUserFacingErrorMessage(
          recalcError,
          t('recalcFailed', 'No se pudo recalcular el año'),
          indicatorsErrorMessageOptions(t),
        ),
      );
    } finally {
      setRecalcularRunning(false);
      actionLockRef.current = false;
    }
  };

  const renderSummary = () => {
    if (!summary) {
      return null;
    }
    if (summary.kind === 'calcular') {
      const { result } = summary;
      const hasErrors = result.errores.length > 0;
      const isTotalFailure = isBatchTotalFailure({
        successes: result.calculados,
        errorCount: result.errores.length,
        total: result.total,
      });
      const kind: 'success' | 'warning' | 'error' = isTotalFailure ? 'error' : hasErrors ? 'warning' : 'success';
      const subtitle = isTotalFailure
        ? t('recalcSummaryTotalError', '{{calculados}} de {{total}} calculados, todos con error', {
            calculados: result.calculados,
            total: result.total,
          })
        : hasErrors
          ? t('recalcSummaryPartial', '{{calculados}} de {{total}} calculados, {{errores}} con error', {
              calculados: result.calculados,
              total: result.total,
              errores: result.errores.length,
            })
          : t('recalcSummaryOk', '{{calculados}} de {{total}} calculados correctamente', {
              calculados: result.calculados,
              total: result.total,
            });
      return (
        <div className={styles.summaryBlock}>
          <InlineNotification
            kind={kind}
            lowContrast
            hideCloseButton={false}
            onCloseButtonClick={() => setSummary(null)}
            title={
              isTotalFailure
                ? t('recalcSummaryErrorTitle', 'Cálculo con errores')
                : t('recalcSummaryTitle', 'Cálculo finalizado')
            }
            subtitle={subtitle}
          />
          {hasErrors ? (
            <ul className={styles.failedList} aria-label={t('recalcSummaryFailedAria', 'Indicadores con error')}>
              {result.errores.map((err) => (
                <li key={err.indicador_id}>
                  <strong>{err.indicador_nombre}</strong>
                  {' ('}
                  {err.indicador_id}
                  {'): '}
                  {t('indicatorCalculationFailed', 'No se pudo calcular este indicador.')}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      );
    }
    const { result, anio } = summary;
    const hasErrors = result.errores.length > 0;
    const isTotalFailure = isBatchTotalFailure({
      successes: result.recalculados,
      errorCount: result.errores.length,
      total: result.total,
    });
    const kind: 'success' | 'warning' | 'error' = isTotalFailure ? 'error' : hasErrors ? 'warning' : 'success';
    const subtitle = isTotalFailure
      ? t('recalcSummaryRecalcTotalError', '{{anio}}: {{recalculados}} recalculados, todos con error', {
          anio,
          recalculados: result.recalculados,
        })
      : hasErrors
        ? t('recalcSummaryRecalcPartial', '{{anio}}: {{recalculados}} recalculados, {{errores}} con error', {
            anio,
            recalculados: result.recalculados,
            errores: result.errores.length,
          })
        : t('recalcSummaryRecalcOk', '{{anio}}: {{recalculados}} recalculados correctamente', {
            anio,
            recalculados: result.recalculados,
          });
    return (
      <div className={styles.summaryBlock}>
        <InlineNotification
          kind={kind}
          lowContrast
          hideCloseButton={false}
          onCloseButtonClick={() => setSummary(null)}
          title={
            isTotalFailure
              ? t('recalcSummaryRecalcErrorTitle', 'Recálculo anual con errores')
              : t('recalcSummaryRecalcTitle', 'Recálculo anual finalizado')
          }
          subtitle={subtitle}
        />
        {hasErrors ? (
          <ul className={styles.failedList} aria-label={t('recalcSummaryFailedAria', 'Indicadores con error')}>
            {result.errores.map((err) => (
              <li key={`${err.indicador_id}-${err.mes}`}>
                <strong>{err.indicador_nombre}</strong>
                {' ('}
                {err.indicador_id}
                {err.mes ? `, ${t('month', 'mes')} ${err.mes}` : ''}
                {'): '}
                {t('indicatorRecalculationFailed', 'No se pudo recalcular este indicador para el mes indicado.')}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    );
  };

  const isLoading = viewMode === 'historical' ? historicalLoading : seriesLoading;
  const error = viewMode === 'historical' ? historicalError : seriesError;

  const granularityLabels: Record<Granularity, string> = {
    mensual: t('monthly', 'Mensual'),
    trimestral: t('quarterly', 'Trimestral'),
    semestral: t('semiannual', 'Semestral'),
    anual: t('annual', 'Anual'),
  };

  const periodName = (row: SerieRow): string => {
    if (row.trimestre) {
      return t('quarterNumber', 'Trimestre {{num}}', { num: row.trimestre });
    }
    if (row.semestre) {
      return t('semesterNumber', 'Semestre {{num}}', { num: row.semestre });
    }
    return row.periodo_label;
  };

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <PageHeading
          title={t('results', 'Resultados')}
          subtitle={t('resultsSubtitle', 'Consulte los resultados de cada mes o vuelva a calcularlos.')}
        />
        <div className={styles.headerActions}>
          <Button kind="tertiary" onClick={openRecalcularModal} disabled={anyActionRunning}>
            {t('recalculateYear', 'Recalcular año')}
          </Button>
          <Button onClick={openCalculateModal} disabled={anyActionRunning}>
            {isCalcularRunning ? (
              <InlineLoading description={t('calculating', 'Calculando...')} />
            ) : (
              t('calculateNow', 'Calcular ahora')
            )}
          </Button>
        </div>
      </div>

      {renderSummary()}

      <div className={styles.filtersPanel}>
        <Select
          id="resultado-indicador"
          labelText={t('indicator', 'Indicador')}
          value={indicadorIdParam}
          onChange={(event) => selectIndicador(event.target.value)}
        >
          <SelectItem value="" text={t('allIndicators', 'Todos los indicadores')} />
          {(indicadores ?? []).map((indicador) => (
            <SelectItem key={indicador.id} value={String(indicador.id)} text={indicador.nombre} />
          ))}
        </Select>
        {viewMode === 'series' ? (
          <Select
            id="resultado-anio"
            labelText={t('seriesYear', 'Año de la serie')}
            value={selectedYear}
            onChange={(event) => selectYear(Number(event.target.value))}
          >
            {yearOptions.map((year) => (
              <SelectItem key={year} value={year} text={String(year)} />
            ))}
          </Select>
        ) : (
          <>
            <OpenmrsDatePicker
              id="resultado-desde"
              labelText={t('from', 'Desde')}
              value={periodoInicio}
              onChange={(date) => {
                setPage(1);
                setPeriodoInicio(date ?? null);
              }}
            />
            <OpenmrsDatePicker
              id="resultado-hasta"
              labelText={t('to', 'Hasta')}
              value={periodoFin}
              onChange={(date) => {
                setPage(1);
                setPeriodoFin(date ?? null);
              }}
            />
          </>
        )}
      </div>

      {periodRangeInvalid && viewMode === 'historical' ? (
        <InlineNotification
          kind="error"
          lowContrast
          hideCloseButton
          title={t('periodRangeInvalid', 'La fecha de inicio debe ser anterior o igual a la fecha de fin.')}
        />
      ) : null}

      {/* View mode switcher + granularity */}
      <div className={`${styles.headerActions} ${styles.contentSwitcherRow}`}>
        <ContentSwitcher
          onChange={({ name }) => setViewMode(name as 'historical' | 'series')}
          selectedIndex={viewMode === 'series' ? 0 : 1}
        >
          <Switch name="series" text={t('timeSeries', 'Series temporales')} />
          <Switch name="historical" text={t('historical', 'Histórico')} />
        </ContentSwitcher>

        {viewMode === 'series' && indicadorId !== null ? (
          <Select
            id="granularity"
            labelText={t('granularity', 'Periodicidad')}
            value={granularity}
            onChange={(event) => setGranularity(event.target.value as Granularity)}
            size="sm"
          >
            <SelectItem value="mensual" text={t('monthly', 'Mensual')} />
            <SelectItem value="trimestral" text={t('quarterly', 'Trimestral')} />
            <SelectItem value="semestral" text={t('semiannual', 'Semestral')} />
            <SelectItem value="anual" text={t('annual', 'Anual')} />
          </Select>
        ) : null}
      </div>

      {isLoading ? <InlineLoading description={t('loadingResults', 'Cargando resultados...')} /> : null}
      {error ? (
        <div className={styles.errorBanner}>
          {getUserFacingErrorMessage(
            error,
            t('resultsLoadFailed', 'No se pudieron cargar los resultados.'),
            indicatorsErrorMessageOptions(t),
          )}
        </div>
      ) : null}

      {/* ── Meta progress card (series view only) ── */}
      {!isLoading && !error && viewMode === 'series' && indicadorId !== null && seriesData?.items.length
        ? (() => {
            // Find first row with a non-null meta
            const metaRow = seriesData.items.find((item) => item.meta != null);
            if (metaRow?.meta == null || !Number.isFinite(metaRow.meta)) {
              return null;
            }
            // Calculate accumulated value from all rows
            const accumulatedValue = seriesData.items.reduce(
              (sum, item) => sum + (Number.isFinite(item.valor) ? item.valor : 0),
              0,
            );
            return <MetaProgressCard meta={metaRow.meta} currentValue={accumulatedValue} />;
          })()
        : null}

      {/* ── Series view ── */}
      {!isLoading && !error && viewMode === 'series' ? (
        indicadorId !== null ? (
          seriesData?.items.length ? (
            <>
              {granularity !== 'mensual' ? (
                <p className={styles.tableNote}>
                  {t(
                    'monthsAddedNote',
                    'El valor es la suma de los meses. Si el indicador cuenta pacientes, quien se atendió en varios meses se cuenta en cada uno.',
                  )}
                </p>
              ) : null}
              <div className={styles.tableSurface}>
                <Table
                  aria-label={t('seriesTableAria', 'Serie temporal — {{granularity}}', {
                    granularity: granularityLabels[granularity],
                  })}
                >
                  <TableHead>
                    <TableRow>
                      <TableHeader>{t('period', 'Periodo')}</TableHeader>
                      <TableHeader>{t('value', 'Valor')}</TableHeader>
                      <TableHeader>{t('monthsAvailable', 'Meses disponibles')}</TableHeader>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {seriesData.items.map((item) => (
                      <TableRow key={`${item.periodo_label}-${item.anio}`}>
                        <TableCell>{periodName(item)}</TableCell>
                        <TableCell>{item.valor}</TableCell>
                        <TableCell>
                          {item.meses_disponibles >= PERIOD_MONTHS[granularity] ? (
                            <Tag type="green">
                              {item.meses_disponibles}/{PERIOD_MONTHS[granularity]}
                            </Tag>
                          ) : (
                            <Tag type="gray">
                              {item.meses_disponibles}/{PERIOD_MONTHS[granularity]}
                            </Tag>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          ) : (
            <Tile className={styles.empty}>
              {t('noSeriesData', 'No hay datos de serie para el indicador y año seleccionados.')}
            </Tile>
          )
        ) : (
          <Tile className={styles.empty}>
            {t('selectIndicatorForSeries', 'Seleccione un indicador para ver su serie temporal.')}
          </Tile>
        )
      ) : null}

      {/* ── Historical paginated view ── */}
      {!isLoading && !error && viewMode === 'historical' ? (
        historicalData?.items.length ? (
          <>
            <div className={styles.tableSurface}>
              <Table aria-label={t('historicalTableAria', 'Resultados de indicadores')}>
                <TableHead>
                  <TableRow>
                    <TableHeader>{t('indicator', 'Indicador')}</TableHeader>
                    <TableHeader>{t('period', 'Periodo')}</TableHeader>
                    <TableHeader>{t('value', 'Valor')}</TableHeader>
                    <TableHeader>{t('currentResult', 'Vigente')}</TableHeader>
                    <TableHeader className={styles.wideOnly}>{t('calculatedAtFull', 'Calculado')}</TableHeader>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {historicalData.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className={styles.nameCell}>
                        {item.indicador_nombre ?? '-'}
                        {item.indicador_version_num ? (
                          <p className={styles.rowNote}>
                            {t('versionNumber', 'Versión #{{num}}', { num: item.indicador_version_num })}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        {formatDay(item.periodo_inicio)} – {formatDay(item.periodo_fin)}
                      </TableCell>
                      <TableCell>{item.valor}</TableCell>
                      <TableCell>{item.es_canonico ? t('yes', 'Sí') : t('no', 'No')}</TableCell>
                      <TableCell className={styles.wideOnly}>{formatDate(parseDate(item.calculado_en))}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <AppPagination
              page={page}
              pageSize={pageSize}
              pageSizes={[10, 20, 50]}
              totalItems={historicalData.total}
              onChange={({ page, pageSize }: { page: number; pageSize: number }) => {
                setPage(page);
                setPageSize(pageSize);
              }}
              size="sm"
            />
          </>
        ) : (
          <Tile className={styles.empty}>{t('noResults', 'No hay resultados para los filtros seleccionados.')}</Tile>
        )
      ) : null}

      <Modal
        open={isCalculateModalOpen}
        modalHeading={t('calculateNow', 'Calcular ahora')}
        primaryButtonText={
          isCalcularRunning ? (
            <InlineLoading description={t('calculating', 'Calculando...')} />
          ) : (
            t('calculate', 'Calcular')
          )
        }
        primaryButtonDisabled={isCalcularRunning}
        secondaryButtonText={t('cancel', 'Cancelar')}
        onRequestClose={() => {
          if (!isCalcularRunning) {
            setCalculateModalOpen(false);
          }
        }}
        onRequestSubmit={() => void handleCalcular()}
      >
        <p className={styles.modalBodyText}>
          {t(
            'calculateNowConfirmation',
            'Esta acción calculará los indicadores activos y actualizará sus resultados. ¿Desea continuar?',
          )}
        </p>
      </Modal>

      <Modal
        open={isRecalcModalOpen}
        modalHeading={t('recalculateYear', 'Recalcular año')}
        primaryButtonText={
          isRecalcularRunning ? (
            <InlineLoading description={t('recalculating', 'Recalculando...')} />
          ) : (
            t('confirm', 'Confirmar')
          )
        }
        primaryButtonDisabled={isRecalcularRunning}
        secondaryButtonText={t('cancel', 'Cancelar')}
        onRequestClose={() => {
          if (!isRecalcularRunning) {
            setRecalcModalOpen(false);
          }
        }}
        onRequestSubmit={handleRecalcularConfirm}
      >
        <p className={styles.modalBodyText}>
          {t(
            'recalcModalBody',
            'Esta acción recalcula todos los meses del año seleccionado para los indicadores activos. Si hay un indicador seleccionado en los filtros, sólo se recalcula ese indicador.',
          )}
        </p>
        <NumberInput
          id="recalc-anio"
          label={t('year', 'Año')}
          min={MIN_INDICATOR_YEAR}
          max={currentYear()}
          value={recalcAnio}
          onChange={(_event, { value }) => {
            const numeric = typeof value === 'number' ? value : Number(value);
            setRecalcAnio(numeric);
            if (recalcAnioError) {
              setRecalcAnioError(null);
            }
          }}
          invalid={Boolean(recalcAnioError)}
          invalidText={recalcAnioError ?? undefined}
          allowEmpty={false}
        />
        {indicadorId !== null ? (
          <p className={styles.scopeHint}>
            {t('recalcModalScopeHint', 'Se recalculará solo el indicador seleccionado: {{nombre}}.', {
              nombre: indicadores?.find((i) => i.id === indicadorId)?.nombre ?? indicadorIdParam,
            })}
          </p>
        ) : null}
      </Modal>
    </div>
  );
};

export default ResultadosPage;
