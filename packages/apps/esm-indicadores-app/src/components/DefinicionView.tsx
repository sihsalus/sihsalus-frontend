import type { TFunction } from 'i18next';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import type { DefinicionIndicadorForm, DiagnosticoOption, PoblacionForm, TipoDiagnostico } from '../api/types';
import {
  useResolvedDiagnosticos,
  useResolvedEncounterTypes,
  useResolvedLocations,
  useResolvedOrdenes,
} from '../features/indicadores/hooks';
import styles from '../indicators-dashboard.module.scss';

export interface ResolvedDefinitionNames {
  locationNames: Map<string, string>;
  diagnosticoNames: Map<string, DiagnosticoOption>;
  ordenNames: Map<string, string>;
  encounterTypeNames: Map<string, string>;
}

interface DefinicionViewProps {
  definicion: DefinicionIndicadorForm;
  /**
   * Pre-resolved uuid → name maps (e.g. provided by the detail page for all
   * version definitions at once). When present, no resolve hooks run and no
   * additional network requests are made for this view.
   */
  resolved?: ResolvedDefinitionNames;
}

/**
 * Says the ages in the same terms as the calculation: whoever has already
 * reached the maximum in years or months is left out, while a maximum in days
 * is included.
 */
function describeAges(poblacion: PoblacionForm | undefined, t: TFunction): string | null {
  const limits = [
    poblacion?.min_anios !== undefined && t('ageFromYears', 'desde {{count}} años', { count: poblacion.min_anios }),
    poblacion?.min_meses !== undefined && t('ageFromMonths', 'desde {{count}} meses', { count: poblacion.min_meses }),
    poblacion?.min_dias !== undefined && t('ageFromDays', 'desde {{count}} días', { count: poblacion.min_dias }),
    poblacion?.max_anios_excl !== undefined &&
      t('ageUnderYears', 'menos de {{count}} años', { count: poblacion.max_anios_excl }),
    poblacion?.max_meses_excl !== undefined &&
      t('ageUnderMonths', 'menos de {{count}} meses', { count: poblacion.max_meses_excl }),
    poblacion?.max_dias !== undefined && t('ageUpToDays', 'hasta {{count}} días', { count: poblacion.max_dias }),
  ].filter(Boolean);

  return limits.length ? limits.join(', ') : null;
}

const DefinicionView: React.FC<DefinicionViewProps> = ({ definicion, resolved }) => {
  const { t } = useTranslation();
  const tipoDiagnosticoLabels: Record<TipoDiagnostico, string> = {
    definitivo: t('definitive', 'Definitivo'),
    presuntivo: t('presumptive', 'Presuntivo'),
  };
  const locationUuids = useMemo(() => definicion.evento?.location_uuids ?? [], [definicion.evento?.location_uuids]);
  const diagnosticoUuids = useMemo(
    () => definicion.evento?.diagnosticos?.flatMap((item) => item.concepto_uuids) ?? [],
    [definicion.evento?.diagnosticos],
  );
  const ordenUuids = useMemo(
    () => definicion.evento?.ordenes?.map((item) => item.concepto_uuid) ?? [],
    [definicion.evento?.ordenes],
  );
  const encounterTypeUuids = useMemo(
    () => definicion.evento?.encounter_type_uuids ?? [],
    [definicion.evento?.encounter_type_uuids],
  );

  // With pre-resolved maps the hooks receive an empty list, so their SWR
  // keys stay null and no requests are issued.
  const { displayMap } = useResolvedLocations(resolved ? [] : locationUuids);
  const { resolveMap } = useResolvedDiagnosticos(resolved ? [] : diagnosticoUuids);
  const { data: ordenesData } = useResolvedOrdenes(resolved ? [] : ordenUuids);
  const { displayMap: encounterTypesData } = useResolvedEncounterTypes(resolved ? [] : encounterTypeUuids);

  const locationNames = resolved?.locationNames ?? displayMap;
  const diagnosticoNames = resolved?.diagnosticoNames ?? resolveMap;
  // Order names arrive as a Record from the hook but as a Map when
  // pre-resolved; normalize to a Map so the render path is uniform.
  const ordenNames = useMemo(
    () => resolved?.ordenNames ?? (ordenesData ? new Map(Object.entries(ordenesData)) : new Map<string, string>()),
    [resolved, ordenesData],
  );
  const encounterTypeNames = resolved?.encounterTypeNames ?? encounterTypesData;

  const tipoLabel =
    definicion.tipo === 'conteo_atenciones'
      ? t('countEncounters', 'Conteo de atenciones')
      : t('countPatients', 'Conteo de pacientes');
  const sexoLabel =
    definicion.poblacion?.sexo === 'F'
      ? t('female', 'Femenino')
      : definicion.poblacion?.sexo === 'M'
        ? t('male', 'Masculino')
        : t('noFilter', 'Sin filtro');

  return (
    <div className={styles.definitionList}>
      <div>
        <strong>{t('definitionType', 'Tipo:')}</strong> {tipoLabel}
      </div>
      <div>
        <strong>{t('definitionLocations', 'Servicios:')}</strong>{' '}
        {locationUuids.length
          ? locationUuids.map((uuid) => locationNames.get(uuid) ?? uuid).join(', ')
          : t('all', 'Todos')}
      </div>
      <div>
        <strong>{t('definitionMinOccurrences', 'Mínimo de ocurrencias:')}</strong>{' '}
        {definicion.evento?.minimo_ocurrencias ?? 1}
      </div>
      <div>
        <strong>{t('definitionEncounterTypes', 'Tipos de atención:')}</strong>{' '}
        {encounterTypeUuids.length
          ? encounterTypeUuids.map((uuid) => encounterTypeNames.get(uuid) ?? uuid).join(', ')
          : t('noFilter', 'Sin filtro')}
      </div>
      <div>
        <strong>{t('definitionDiagnostics', 'Diagnósticos:')}</strong>{' '}
        {definicion.evento?.diagnosticos?.length
          ? definicion.evento.diagnosticos
              .map((item) => {
                const names = item.concepto_uuids.map((uuid) => diagnosticoNames.get(uuid)?.nombre ?? uuid).join(', ');
                return item.tipo_diagnostico ? `${names} (${tipoDiagnosticoLabels[item.tipo_diagnostico]})` : names;
              })
              .join(', ')
          : t('noFilter', 'Sin filtro')}
      </div>
      <div>
        <strong>{t('definitionOrders', 'Órdenes:')}</strong>{' '}
        {definicion.evento?.ordenes?.length
          ? definicion.evento.ordenes.map((item) => ordenNames.get(item.concepto_uuid) ?? item.concepto_uuid).join(', ')
          : t('noFilter', 'Sin filtro')}
      </div>
      <div>
        <strong>{t('definitionSex', 'Sexo:')}</strong> {sexoLabel}
      </div>
      <div>
        <strong>{t('definitionAge', 'Edad:')}</strong>{' '}
        {describeAges(definicion.poblacion, t) ?? t('noFilter', 'Sin filtro')}
      </div>
    </div>
  );
};

export default DefinicionView;
