import { SkeletonIcon, SkeletonText } from '@carbon/react';
import {
  ConfigurableLink,
  ExtensionSlot,
  PatientBannerActionsMenu,
  PatientBannerContactDetails,
  PatientBannerToggleContactDetailsButton,
  PatientPhoto,
  useConfig,
  useLayoutType,
  useVisit,
} from '@openmrs/esm-framework';
import classNames from 'classnames';
import React, { useCallback, useContext, useMemo, useState } from 'react';

import { type PatientSearchConfig } from '../../../config-schema';
import { usePatientChartAccess, usePatientEditAccess } from '../../../patient-chart-access';
import { PatientSearchContext, usePatientSearchContext2 } from '../../../patient-search-context';
import { getSearchedPatientDisplayName, mapSearchedPatientToFhir } from '../../../patient-search-result.utils';
import { SihsalusPatientInfo } from '../../../sihsalus-patient-info/sihsalus-patient-info.component';
import { type SearchedPatient } from '../../../types';

import styles from './patient-banner.scss';

interface ClickablePatientContainerProps {
  canAccessPatientChart: boolean;
  canEditPatient: boolean;
  children: React.ReactNode;
  patient: fhir4.Patient;
  patientUuid: string;
}

interface PatientBannerProps {
  patient: SearchedPatient;
  patientUuid: string;
  hideActionsOverflow?: boolean;
}

const PatientBanner: React.FC<PatientBannerProps> = ({
  patient,
  patientUuid,
  hideActionsOverflow: hideActionsOverflowProp,
}) => {
  const layout = useLayoutType();
  const isTablet = layout === 'tablet';
  const {
    activeVisit,
    currentVisit,
    error: visitError,
    isLoading: isVisitLoading,
    isValidating: isVisitValidating,
  } = useVisit(patientUuid);
  const effectiveVisit = currentVisit ?? activeVisit;
  const { nonNavigationSelectPatientAction, showPrimaryActions } = useContext(PatientSearchContext);
  const patientSearchContext2 = usePatientSearchContext2();
  const canAccessPatientChart = usePatientChartAccess();
  const canEditPatient = usePatientEditAccess();
  const isEmbeddedSelection = Boolean(nonNavigationSelectPatientAction || patientSearchContext2?.onPatientSelected);
  const allowsEmbeddedStartVisit = Boolean(
    patientSearchContext2?.onPatientSelected && patientSearchContext2.startVisitWorkspaceName,
  );
  const hideActionsOverflow = hideActionsOverflowProp ?? isEmbeddedSelection;

  const patientName = getSearchedPatientDisplayName(patient);
  const isDeceased = Boolean(patient.person.dead || patient.person.deathDate);
  const canStartVisit = !isDeceased && !effectiveVisit && !isVisitLoading && !isVisitValidating && !visitError;

  const [showContactDetails, setShowContactDetails] = useState(false);

  const handleToggleContactDetails = useCallback(() => {
    setShowContactDetails((value) => !value);
  }, []);

  const fhirMappedPatient = useMemo(() => mapSearchedPatientToFhir(patient), [patient]);

  const handleSelectPatient = useCallback(
    (selectedPatientUuid: string) => {
      if (patientSearchContext2?.onPatientSelected) {
        patientSearchContext2.onPatientSelected(
          selectedPatientUuid,
          fhirMappedPatient,
          patientSearchContext2.launchChildWorkspace,
          patientSearchContext2.closeWorkspace,
        );
        return;
      }

      nonNavigationSelectPatientAction?.(selectedPatientUuid);
    },
    [fhirMappedPatient, nonNavigationSelectPatientAction, patientSearchContext2],
  );
  const selectPatientAction =
    nonNavigationSelectPatientAction || patientSearchContext2?.onPatientSelected ? handleSelectPatient : undefined;
  const startVisitButtonSlotName = patientSearchContext2?.startVisitWorkspaceName
    ? 'start-visit-button-slot2'
    : 'start-visit-button-slot';
  const startVisitButtonSlotState = patientSearchContext2?.startVisitWorkspaceName
    ? {
        patient: fhirMappedPatient,
        patientUuid,
        launchChildWorkspace: patientSearchContext2.launchChildWorkspace,
        startVisitWorkspaceName: patientSearchContext2.startVisitWorkspaceName,
        startVisitWorkspaceProps: {
          ...patientSearchContext2.startVisitWorkspaceProps,
          onQueueEntryAdded: () => {
            void patientSearchContext2.closeWorkspace({ closeWindow: true, discardUnsavedChanges: true });
          },
        },
      }
    : {
        patientUuid,
      };

  return (
    <>
      <div
        className={classNames(styles.container, {
          [styles.deceasedPatientContainer]: isDeceased,
          [styles.activePatientContainer]: !isDeceased,
        })}
        role="banner"
      >
        <ClickablePatientContainer
          canAccessPatientChart={canAccessPatientChart}
          canEditPatient={canEditPatient}
          patient={fhirMappedPatient}
          patientUuid={patientUuid}
        >
          <div className={styles.patientAvatar} role="img">
            <PatientPhoto patientUuid={patientUuid} patientName={patientName} />
          </div>
          <SihsalusPatientInfo patient={fhirMappedPatient} renderedFrom="patient-search" />
        </ClickablePatientContainer>
        <div className={styles.actionButtons}>
          <PatientBannerToggleContactDetailsButton
            className={styles.toggleContactDetailsButton}
            showContactDetails={showContactDetails}
            toggleContactDetails={handleToggleContactDetails}
          />
          <div className={styles.rightActions}>
            {!isEmbeddedSelection && !hideActionsOverflow ? (
              <PatientBannerActionsMenu
                actionsSlotName="patient-search-actions-slot"
                additionalActionsSlotState={{
                  selectPatientAction,
                  launchPatientChart: canAccessPatientChart,
                }}
                patient={fhirMappedPatient}
                patientUuid={patientUuid}
              />
            ) : null}
            {(!isEmbeddedSelection || showPrimaryActions) && !isDeceased ? (
              <ExtensionSlot name="patient-search-primary-actions-slot" state={{ patientUuid, selectPatientAction }} />
            ) : null}
            {canStartVisit && (!isEmbeddedSelection || allowsEmbeddedStartVisit) ? (
              <ExtensionSlot name={startVisitButtonSlotName} state={startVisitButtonSlotState} />
            ) : null}
          </div>
        </div>
        <div>
          {showContactDetails && (
            <div
              className={classNames(styles.contactDetails, {
                [styles.deceasedContactDetails]: isDeceased,
                [styles.tabletContactDetails]: isTablet,
              })}
            >
              <PatientBannerContactDetails deceased={isDeceased} patientId={patientUuid} />
            </div>
          )}
        </div>
      </div>
    </>
  );
};

const ClickablePatientContainer = ({
  canAccessPatientChart,
  canEditPatient,
  patient,
  patientUuid,
  children,
}: ClickablePatientContainerProps) => {
  const { nonNavigationSelectPatientAction, patientClickSideEffect } = useContext(PatientSearchContext);
  const patientSearchContext2 = usePatientSearchContext2();
  const config = useConfig<PatientSearchConfig>();

  const handleClick = useCallback(() => {
    if (patientSearchContext2?.onPatientSelected) {
      patientSearchContext2.onPatientSelected(
        patientUuid,
        patient,
        patientSearchContext2.launchChildWorkspace,
        patientSearchContext2.closeWorkspace,
      );
    } else {
      nonNavigationSelectPatientAction?.(patientUuid);
    }
    patientClickSideEffect?.(patientUuid);
  }, [nonNavigationSelectPatientAction, patient, patientClickSideEffect, patientSearchContext2, patientUuid]);

  const handleBeforeNavigate = useCallback(() => {
    patientClickSideEffect?.(patientUuid);
  }, [patientClickSideEffect, patientUuid]);

  if (nonNavigationSelectPatientAction || patientSearchContext2?.onPatientSelected) {
    return (
      <button
        type="button"
        className={classNames(styles.patientBannerButton, styles.patientBanner, {
          [styles.patientAvatarButton]: nonNavigationSelectPatientAction,
        })}
        key={patientUuid}
        onClick={handleClick}
      >
        {children}
      </button>
    );
  }

  if (canAccessPatientChart) {
    return (
      <ConfigurableLink
        className={styles.patientBanner}
        onBeforeNavigate={handleBeforeNavigate}
        to={config.search.patientChartUrl}
        templateParams={{ patientUuid: patientUuid }}
      >
        {children}
      </ConfigurableLink>
    );
  }

  if (canEditPatient) {
    return (
      <ConfigurableLink className={styles.patientBanner} to={`${globalThis.spaBase}/patient/${patientUuid}/edit`}>
        {children}
      </ConfigurableLink>
    );
  }

  return <div className={styles.patientBanner}>{children}</div>;
};

export const PatientBannerSkeleton = () => {
  return (
    <div className={styles.container} role="banner">
      <div className={styles.patientBanner}>
        <SkeletonIcon className={styles.patientAvatar} />
        <div className={classNames(styles.patientNameRow, styles.patientInfo)}>
          <div className={styles.flexRow}>
            <SkeletonText />
          </div>
          <div className={styles.identifiers}>
            <SkeletonText />
          </div>
        </div>
      </div>
      <div className={styles.emptyStateActionButtonsContainer}>
        <SkeletonText />
      </div>
    </div>
  );
};

export default PatientBanner;
