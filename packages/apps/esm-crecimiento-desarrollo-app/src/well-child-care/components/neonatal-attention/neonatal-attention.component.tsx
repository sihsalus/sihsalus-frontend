import { useConfig, userHasAccess, useSession } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { ConfigObject } from '../../../config-schema';
import { neonatalCareWritePrivileges } from '../../../constants';
import { useCREDFormLauncher } from '../../../hooks/useCREDFormLauncher';
import { useLatestValidEncounter } from '@openmrs/esm-patient-common-lib';
import PatientSummaryTable from '../../../ui/patient-summary-table/patient-summary-table.component';

interface ImmediateNewbornAttentionProps {
  patientUuid: string;
}

const NeonatalAttention: React.FC<ImmediateNewbornAttentionProps> = ({ patientUuid }) => {
  const { t } = useTranslation('@sihsalus/esm-cred-app');
  const session = useSession();
  const canEdit = userHasAccess(neonatalCareWritePrivileges, session?.user);
  const config = useConfig() as ConfigObject;
  const { neonatalConcepts } = config;
  const headerTitle = t('immediateNewbornAttention', 'Atención inmediata del recién nacido');
  const displayText = t('immediateNewbornAttention', 'Atención inmediata del recién nacido');
  const { encounter, isLoading, error, mutate } = useLatestValidEncounter(
    patientUuid,
    config.encounterTypes.atencionInmediata,
    config.formsList.atencionImmediataNewborn,
  );
  const { launchForm, isLoading: isLoadingForm } = useCREDFormLauncher('atencionImmediataNewborn', undefined, encounter?.form?.uuid);

  // Procesar observaciones, manejando múltiples valores para checkboxes
  const obsData = React.useMemo(() => {
    if (!encounter?.obs) return {};
    const obsMap: { [key: string]: string | number | Array<string | number> } = {};
    encounter.obs.forEach((obs) => {
      const conceptUuid = obs.concept.uuid;
      const value = typeof obs.value === 'object' ? (obs.value?.display ?? '') : obs.value;
      if (obsMap[conceptUuid]) {
        // Si ya existe, convertir a array para checkboxes
        obsMap[conceptUuid] = Array.isArray(obsMap[conceptUuid])
          ? [...obsMap[conceptUuid], value]
          : [obsMap[conceptUuid], value];
      } else {
        obsMap[conceptUuid] = value;
      }
    });
    return obsMap;
  }, [encounter]);

  const handleLaunchForm = React.useCallback(() => {
    launchForm(encounter?.uuid || '', () => mutate());
  }, [encounter?.uuid, launchForm, mutate]);

  const dataHook = () => ({
    data: encounter ? [obsData] : [],
    isLoading: isLoading || (canEdit && isLoadingForm),
    error,
    mutate,
  });

  const rowConfig = [
    {
      id: 'immediateAssessment',
      label: t('immediateAssessment', 'Valoración Inmediata del Recién Nacido'),
      dataKey: neonatalConcepts.immediateAssessmentUuid,
    },
    {
      id: 'birthQuestionnaire',
      label: t('birthQuestionnaire', 'Cuestionario Inmediato para Nacimiento'),
      dataKey: neonatalConcepts.birthQuestionnaireUuid,
    },
    { id: 'cordClamping', label: t('cordClamping', 'Clampado'), dataKey: neonatalConcepts.cordClampingUuid },
    {
      id: 'skinToSkinDuration',
      label: t('skinToSkinDuration', 'Duración observada del contacto piel a piel'),
      dataKey: neonatalConcepts.skinToSkinDurationUuid,
      unit: 'min',
    },
    {
      id: 'skinToSkinHistoricalInterval',
      label: t('skinToSkinHistoricalInterval', 'Intervalo histórico de contacto piel a piel'),
      dataKey: neonatalConcepts.skinToSkinContactUuid,
    },
    {
      id: 'oxygenSupport',
      label: t('oxygenSupport', 'Soporte de Oxígeno'),
      dataKey: neonatalConcepts.oxygenSupportUuid,
    },
    {
      id: 'vitaminKAdmin',
      label: t('vitaminKAdmin', 'Administración de Vitamina K'),
      dataKey: neonatalConcepts.vitaminKAdminUuid,
    },
    { id: 'apgar1Min', label: t('apgar1Min', 'Apgar 1 Minuto'), dataKey: neonatalConcepts.apgar1MinUuid },
    { id: 'apgar5Min', label: t('apgar5Min', 'Apgar 5 Minutos'), dataKey: neonatalConcepts.apgar5MinUuid },
    {
      id: 'apgar10Min',
      label: t('apgar10Min', 'Apgar 10 Minutos'),
      dataKey: neonatalConcepts.apgar10MinUuid,
    },
    {
      id: 'gastricLavage',
      label: t('gastricLavage', 'Lavado Gástrico'),
      dataKey: neonatalConcepts.gastricLavageUuid,
    },
    {
      id: 'gastricLavageCount',
      label: t('gastricLavageCount', 'Cantidad de Lavados Gástricos'),
      dataKey: neonatalConcepts.gastricLavageCountUuid,
    },
    {
      id: 'nursingDiagnosis',
      label: t('nursingDiagnosis', 'Diagnóstico de Enfermería'),
      dataKey: neonatalConcepts.nursingDiagnosisUuid,
    },
  ];

  return (
    <PatientSummaryTable
      patientUuid={patientUuid}
      headerTitle={headerTitle}
      displayText={displayText}
      dataHook={dataHook}
      rowConfig={rowConfig}
      onFormLaunch={canEdit ? handleLaunchForm : undefined}
    />
  );
};

export default NeonatalAttention;
