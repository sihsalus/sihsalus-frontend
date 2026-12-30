import { Button, ButtonSet, InlineLoading, Tag } from '@carbon/react';
import {
  type DefaultWorkspaceProps,
  getUserFacingErrorMessage,
  showSnackbar,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { odontogramContextErrorCode, useOdontogramEncounter } from '../hooks/useOdontogramEncounter';
import OdontogramCanvas from '../odontogram/components/Odontogram';
import { adultConfig } from '../odontogram/config/adultConfig';
import { getOdontogramConfig } from '../odontogram/config/dentition';
import { createEmptyOdontogramData, type OdontogramData } from '../odontogram/types/odontogram';
import useOdontogramDataStore from '../store/odontogramDataStore';
import type { OdontogramRecordType } from '../types/odontogram-record';
import styles from './odontogram-workspace.scss';

interface OdontogramWorkspaceProps extends DefaultWorkspaceProps {
  patientUuid: string;
  encounterUuid?: string;
  /** Passed by the dashboard when launching the workspace */
  workspaceMode?: OdontogramRecordType;
  /** Parent base encounter the attention will be linked to. */
  baseEncounterUuid?: string | null;
  /** Snapshot the editor should start from (empty when creating a new record). */
  initialData?: OdontogramData;
  /** Opens the same panel in read-only mode (used by "Ver en grande"). */
  readOnly?: boolean;
  /** Called after a successful save so the launcher can refresh its data. */
  onSaved?: () => void;
}

// Labels are provided via i18n — these are English fallbacks only
const modeTagI18nKeys: Record<OdontogramRecordType, { type: 'blue' | 'teal'; key: string; fallback: string }> = {
  base: { type: 'blue', key: 'baseOdontogramTag', fallback: 'Odontograma inicial' },
  attention: { type: 'teal', key: 'attentionOdontogramTag', fallback: 'Odontograma evolutivo' },
};

const OdontogramWorkspace: React.FC<OdontogramWorkspaceProps> = ({
  patientUuid,
  encounterUuid,
  workspaceMode = 'base',
  baseEncounterUuid,
  initialData,
  readOnly: onlyPreview = false,
  onSaved,
  closeWorkspace,
}) => {
  const { t } = useTranslation();
  const session = useSession();
  // The panel also opens for whoever only reads the clinical record, to see an odontogram in the whole screen.
  const readOnly = onlyPreview || !userHasAccess('app:hoja.clinica.odontologia.editar', session?.user);
  const { save, isSaving } = useOdontogramEncounter(patientUuid);
  const setPatient = useOdontogramDataStore((s) => s.setPatient);
  const resetData = useOdontogramDataStore((s) => s.resetData);
  const setWorkspaceMode = useOdontogramDataStore((s) => s.setWorkspaceMode);
  const setActiveBaseEncounterUuid = useOdontogramDataStore((s) => s.setActiveBaseEncounterUuid);
  const editData = useOdontogramDataStore((s) => s.data);
  const data = readOnly ? (initialData ?? createEmptyOdontogramData(adultConfig)) : editData;
  const setData = useOdontogramDataStore((s) => s.setData);
  const formSelection = useOdontogramDataStore((s) => s.formSelection);
  const setFormSelection = useOdontogramDataStore((s) => s.setFormSelection);

  // Seed the editor with its own snapshot on mount so it never inherits the
  // record currently previewed in the dashboard (which shares this store).
  // All dependencies are stable for the lifetime of a single launch.
  useEffect(() => {
    // A historical preview must not replace the shared, possibly parked, editing buffer.
    if (readOnly) return;
    setPatient(patientUuid);
    setWorkspaceMode(workspaceMode);
    setData(initialData ?? createEmptyOdontogramData(adultConfig));
    if (baseEncounterUuid) {
      setActiveBaseEncounterUuid(baseEncounterUuid);
    }
  }, [
    readOnly,
    patientUuid,
    workspaceMode,
    baseEncounterUuid,
    initialData,
    setPatient,
    setWorkspaceMode,
    setData,
    setActiveBaseEncounterUuid,
  ]);

  const handleSave = async () => {
    try {
      await save({ patientUuid, encounterUuid, data, recordType: workspaceMode, baseEncounterUuid });
      showSnackbar({
        title: t('odontogramSaved', 'Odontogram saved'),
        kind: 'success',
        subtitle:
          workspaceMode === 'base'
            ? t('odontogramBaseSavedSubtitle', 'Se guardó el odontograma inicial.')
            : t('odontogramAttentionSavedSubtitle', 'Se guardó el odontograma evolutivo.'),
      });
      onSaved?.();
      if (!encounterUuid) {
        resetData();
      }
      closeWorkspace();
    } catch (err) {
      showSnackbar({
        title: t('odontogramSaveError', 'Error saving odontogram'),
        kind: 'error',
        subtitle: getUserFacingErrorMessage(
          err,
          t('odontogramSaveErrorSubtitle', 'Could not save odontogram. Please try again.'),
          {
            logContext: 'Save odontogram workspace',
            codeMessages: {
              [odontogramContextErrorCode]: t(
                'odontogramContextRequired',
                'Start an active visit and verify your session provider and location before recording an odontogram. If the problem continues, contact support.',
              ),
            },
          },
        ),
      });
    }
  };

  const tagMeta = modeTagI18nKeys[workspaceMode];

  return (
    <div className={styles.workspaceContainer}>
      <div className={styles.workspaceContent}>
        <div className={styles.tagContainer}>
          <Tag type={tagMeta.type} size="sm">
            {t(tagMeta.key, tagMeta.fallback)}
          </Tag>
        </div>
        <OdontogramCanvas
          config={getOdontogramConfig(data)}
          allowDentitionChange={!encounterUuid && workspaceMode === 'base' && !isSaving}
          data={data}
          onChange={setData}
          readOnly={readOnly}
          formSelection={readOnly ? undefined : formSelection}
          onFormSelectionChange={readOnly ? undefined : setFormSelection}
        />
      </div>
      {readOnly ? (
        <ButtonSet className={styles.buttonSet}>
          <Button kind="secondary" onClick={() => closeWorkspace()} data-testid="odontogram-close-btn">
            {t('close', 'Cerrar')}
          </Button>
        </ButtonSet>
      ) : (
        <ButtonSet className={styles.buttonSet}>
          <Button kind="secondary" onClick={() => closeWorkspace()} data-testid="odontogram-back-btn">
            {t('back', 'Volver')}
          </Button>
          <Button kind="primary" onClick={handleSave} disabled={isSaving} data-testid="odontogram-save-btn">
            {isSaving ? <InlineLoading description={t('saving', 'Saving...')} /> : t('save', 'Guardar')}
          </Button>
        </ButtonSet>
      )}
    </div>
  );
};

export default OdontogramWorkspace;
