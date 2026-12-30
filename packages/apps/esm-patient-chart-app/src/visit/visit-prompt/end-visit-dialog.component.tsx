import { Button, InlineLoading, InlineNotification, ModalBody, ModalFooter, ModalHeader } from '@carbon/react';
import {
  getConfig,
  getUserFacingErrorMessage,
  openmrsFetch,
  restBaseUrl,
  showSnackbar,
  toOmrsIsoString,
  useVisit,
  type Visit,
} from '@openmrs/esm-framework';
import {
  fetchVisitInsurance,
  getAppointmentStatus,
  getLinkedAppointmentUuids,
  getSisFinancingState,
  launchPatientWorkspace,
  terminalAppointmentStatuses,
} from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useInfiniteVisits2 } from '../visits-widget/visit.resource';

import styles from './end-visit-dialog.scss';

const ModuleFuaRestURL = '/ws/module/fua';
const codigoPrestacionalFormFieldPath = 'codigo-prestacional';

interface EndVisitDialogProps {
  patientUuid: string;
  closeModal: () => void;
}

interface VisitEncounterSummary {
  uuid?: string;
  diagnoses?: Array<{
    rank?: number;
    voided?: boolean;
    diagnosis?: {
      coded?: {
        mappings?: Array<{
          display?: string;
          conceptReferenceTerm?: {
            code?: string;
            conceptSource?: { name?: string; display?: string };
          };
        }>;
        names?: Array<{
          display?: string;
          name?: string;
          conceptNameType?: string;
        }>;
      };
    };
  }>;
  obs?: Array<{
    formFieldPath?: string;
    value?: unknown;
    display?: string;
  }>;
}

interface RequiredVisitSummaryValidation {
  hasCodigoPrestacional: boolean;
  hasPrimaryDiagnosis: boolean;
}

const cie10CodePattern = /^[A-Z][0-9][A-Z0-9.]{1,5}$/i;
const cie10SourcePattern = /icd[-\s]?10|cie[-\s]?10/i;
const encounterPageSize = 100;

function diagnosisHasCataloguedCie10Code(diagnosis: NonNullable<VisitEncounterSummary['diagnoses']>[number]): boolean {
  const coded = diagnosis.diagnosis?.coded;
  const hasMappedCode = coded?.mappings?.some((mapping) => {
    const source =
      mapping.conceptReferenceTerm?.conceptSource?.name?.trim() ||
      mapping.conceptReferenceTerm?.conceptSource?.display?.trim() ||
      mapping.display?.split(':', 1)[0]?.trim() ||
      '';
    const display = mapping.display?.trim() ?? '';
    const separatorIndex = display.lastIndexOf(':');
    const code =
      mapping.conceptReferenceTerm?.code?.trim() ||
      (separatorIndex >= 0 ? display.slice(separatorIndex + 1).trim() : '');

    return cie10SourcePattern.test(source) && cie10CodePattern.test(code);
  });
  if (hasMappedCode) {
    return true;
  }

  return Boolean(
    coded?.names?.some((name) => {
      const value = (name.display ?? name.name)?.trim() ?? '';
      return name.conceptNameType === 'SHORT' && cie10CodePattern.test(value);
    }),
  );
}

function getObsTextValue(obs: NonNullable<VisitEncounterSummary['obs']>[number]) {
  if (obs.value == null) {
    return obs.display ?? '';
  }

  if (typeof obs.value === 'object') {
    const value = obs.value as { display?: unknown; uuid?: unknown };
    return String(value.display ?? value.uuid ?? obs.display ?? '');
  }

  return String(obs.value);
}

async function validateRequiredVisitSummaryFields(
  patientUuid: string,
  visitUuid: string,
): Promise<RequiredVisitSummaryValidation> {
  const customRepresentation =
    'custom:(uuid,diagnoses:(rank,voided,diagnosis:(coded:(mappings:(display,conceptReferenceTerm:(code,conceptSource:(name,display))),names:(display,name,conceptNameType)))),obs:(formFieldPath,value,display))';
  const baseUrl = `${restBaseUrl}/encounter?patient=${patientUuid}&visit=${visitUuid}&v=${customRepresentation}`;
  const encounters: Array<VisitEncounterSummary> = [];
  const seenEncounterUuids = new Set<string>();
  let startIndex = 0;

  while (true) {
    const { data } = await openmrsFetch<{
      results?: Array<VisitEncounterSummary>;
      totalCount?: number;
    }>(`${baseUrl}&limit=${encounterPageSize}&startIndex=${startIndex}&totalCount=true`);
    const page = data?.results ?? [];
    let newEncounterCount = 0;
    page.forEach((encounter) => {
      if (!encounter.uuid || !seenEncounterUuids.has(encounter.uuid)) {
        encounters.push(encounter);
        newEncounterCount += 1;
        if (encounter.uuid) {
          seenEncounterUuids.add(encounter.uuid);
        }
      }
    });

    const totalCount = data?.totalCount;
    const hasMoreByTotal = typeof totalCount === 'number' && encounters.length < totalCount;
    if (!page.length || (!hasMoreByTotal && page.length < encounterPageSize)) {
      break;
    }
    if (!newEncounterCount) {
      throw new Error('Encounter pagination did not advance while validating the visit summary.');
    }
    startIndex += page.length;
  }

  return {
    hasPrimaryDiagnosis: encounters.some((encounter) =>
      encounter.diagnoses?.some(
        (diagnosis) => diagnosis.rank === 1 && !diagnosis.voided && diagnosisHasCataloguedCie10Code(diagnosis),
      ),
    ),
    hasCodigoPrestacional: encounters.some((encounter) =>
      encounter.obs?.some(
        (obs) => obs.formFieldPath === codigoPrestacionalFormFieldPath && Boolean(getObsTextValue(obs).trim()),
      ),
    ),
  };
}

const appointmentsModuleName = '@sihsalus/esm-appointments-app';

interface ClosureNotice {
  kind: 'error' | 'warning';
  message: string;
}

/**
 * A visit can be shared by several appointments; each one is linked to it through a visit attribute.
 * The chart cannot tell which of them belongs to whoever is ending the visit, so a shared visit is
 * kept open while any of its appointments is still in progress, and care is finished from Appointments.
 * A visit with a single linked appointment is not shared and ends as usual.
 *
 * Rejects when the link configuration or an appointment status cannot be read: when in doubt, the
 * visit must not be closed.
 */
async function isSharedVisitWithAppointmentInProgress(visit: Visit): Promise<boolean> {
  if (!visit.attributes?.length) {
    return false;
  }

  // Appointments owns the attribute type that links an appointment to its visit.
  const appointmentsConfig = await getConfig<{ appointmentVisitAttributeTypeUuid?: string }>(appointmentsModuleName);
  const linkedAppointmentUuids = getLinkedAppointmentUuids(
    visit,
    appointmentsConfig?.appointmentVisitAttributeTypeUuid ?? '',
  );
  if (linkedAppointmentUuids.length < 2) {
    return false;
  }

  const statuses = await Promise.all(linkedAppointmentUuids.map((uuid) => getAppointmentStatus(uuid)));
  return statuses.some((status) => !terminalAppointmentStatuses.has(status ?? ''));
}

/**
 * This modal shows up when user clicks on the "End visit" button in the action menu within the
 * patient banner. It should only show when the patient has an active visit. See stop-visit.component.tsx
 * for the button.
 */
const EndVisitDialog: React.FC<EndVisitDialogProps> = ({ patientUuid, closeModal }) => {
  const { t } = useTranslation();
  const { activeVisit, mutate } = useVisit(patientUuid);
  const { mutate: mutateInfiniteVisits } = useInfiniteVisits2(patientUuid);
  const [isFinalizing, setIsFinalizing] = React.useState(false);
  const [closureNotice, setClosureNotice] = React.useState<ClosureNotice | null>(null);

  const handleEndVisitAndGenerateFUA = async () => {
    if (isFinalizing) {
      return;
    }

    if (!activeVisit) {
      showSnackbar({
        title: t('errorGeneratingFUA', 'Error generating FUA'),
        kind: 'error',
        isLowContrast: false,
        subtitle: t('noActiveVisitForFua', 'There is no active visit to create a FUA'),
      });
      return;
    }

    const abortController = new AbortController();
    try {
      setIsFinalizing(true);
      setClosureNotice(null);

      let hasAppointmentInProgress: boolean;
      try {
        hasAppointmentInProgress = await isSharedVisitWithAppointmentInProgress(activeVisit);
      } catch (error: unknown) {
        setClosureNotice({
          kind: 'error',
          message: getUserFacingErrorMessage(
            error,
            t(
              'sharedVisitCheckFailedMessage',
              'Could not check whether another appointment is still in progress in this visit, so it was not ended. Try again.',
            ),
            { logContext: 'Check linked appointments before ending a visit' },
          ),
        });
        return;
      }
      if (hasAppointmentInProgress) {
        setClosureNotice({
          kind: 'warning',
          message: t(
            'sharedVisitKeptOpenMessage',
            'This visit is shared by several appointments and at least one is still in progress, so it stays open. Finish your care from Appointments.',
          ),
        });
        return;
      }

      const shouldGenerateFua = getSisFinancingState(await fetchVisitInsurance(activeVisit.uuid)) === 'active';

      if (shouldGenerateFua) {
        const validation = await validateRequiredVisitSummaryFields(patientUuid, activeVisit.uuid);
        const missingFields = [
          !validation.hasPrimaryDiagnosis ? t('primaryDiagnosis', 'Primary diagnosis') : null,
          !validation.hasCodigoPrestacional ? t('codigoPrestacional', 'Codigo Prestacional') : null,
        ].filter(Boolean);

        if (missingFields.length) {
          setIsFinalizing(false);
          closeModal();
          launchPatientWorkspace('visit-notes-form-workspace', {
            formContext: 'creating',
            openedFrom: 'end-visit-dialog',
          });
          showSnackbar({
            title: t('missingRequiredVisitSummaryFields', 'Missing required visit summary data'),
            kind: 'warning',
            isLowContrast: true,
            subtitle: t(
              'completeRequiredVisitSummaryFields',
              'Complete {{fields}} in Resumen de consulta before finalizing the visit.',
              { fields: missingFields.join(', ') },
            ),
          });
          return;
        }
      }

      await openmrsFetch(`${restBaseUrl}/clinicalvisitclosure`, {
        signal: abortController.signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: {
          visitUuid: activeVisit.uuid,
          stopDatetime: toOmrsIsoString(new Date()),
        },
      });
      void mutate();
      void mutateInfiniteVisits();

      if (shouldGenerateFua) {
        try {
          await openmrsFetch(`${ModuleFuaRestURL}/generateFromVisit/${encodeURIComponent(activeVisit.uuid)}`, {
            method: 'POST',
          });
        } catch (error: unknown) {
          getUserFacingErrorMessage(
            error,
            t(
              'visitEndedFuaPendingDescription',
              'The visit was closed, but FUA generation could not be confirmed. Check FUA Management before retrying.',
            ),
            { logContext: 'Generate FUA after visit closure' },
          );
          closeModal();
          showSnackbar({
            isLowContrast: true,
            kind: 'warning',
            subtitle: t(
              'visitEndedFuaPendingDescription',
              'The visit was closed, but FUA generation could not be confirmed. Check FUA Management before retrying.',
            ),
            title: t('visitEndedFuaPending', 'Visit ended; verify FUA'),
          });
          return;
        }
      }

      closeModal();

      showSnackbar({
        isLowContrast: true,
        kind: 'success',
        subtitle: shouldGenerateFua
          ? t('visitEndedAndFUAGenerated', 'Visit ended and FUA Generated')
          : t('visitEnded', 'Visit ended'),
        title: shouldGenerateFua
          ? t('visitEndedAndFUAGenerated', 'Visit ended and FUA Generated')
          : t('visitEnded', 'Visit ended'),
      });
    } catch (error: unknown) {
      showSnackbar({
        title: t('errorEndingVisit', 'Error ending visit'),
        kind: 'error',
        isLowContrast: false,
        subtitle: getUserFacingErrorMessage(
          error,
          t('errorEndingVisitMessage', 'The visit could not be confirmed as ended. Verify its status before retrying.'),
          { logContext: 'End visit' },
        ),
      });
    } finally {
      setIsFinalizing(false);
    }
  };

  return (
    <div>
      <ModalHeader
        closeModal={closeModal}
        title={t('endActiveVisitConfirmation', 'Are you sure you want to end this active visit?')}
      />
      <ModalBody>
        <p className={styles.bodyShort02}>
          {t('youCanAddAdditionalEncounters', 'You can add additional encounters to this visit in the visit summary.')}
        </p>
        {closureNotice ? (
          <InlineNotification
            hideCloseButton
            kind={closureNotice.kind}
            lowContrast
            role="alert"
            title={t('sharedVisitNotEndedTitle', 'The visit was not ended')}
            subtitle={closureNotice.message}
          />
        ) : null}
        {isFinalizing ? (
          <InlineLoading description={t('finalizingVisit', 'Finalizando consulta...')} status="active" />
        ) : null}
      </ModalBody>
      <ModalFooter>
        <Button kind="secondary" onClick={closeModal} disabled={isFinalizing}>
          {t('cancel', 'Cancel')}
        </Button>
        <Button kind="danger" onClick={() => void handleEndVisitAndGenerateFUA()} disabled={isFinalizing}>
          {isFinalizing ? t('finalizingVisit', 'Finalizando consulta...') : t('endVisit_title', 'Finalizar consulta')}
        </Button>
      </ModalFooter>
    </div>
  );
};

export default EndVisitDialog;
