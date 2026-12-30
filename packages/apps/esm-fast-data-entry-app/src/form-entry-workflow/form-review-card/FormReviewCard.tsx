import { Accordion, AccordionItem, Button } from '@carbon/react';
import {
  type AnsweredObservation,
  getObservationAnswer,
  getObservationQuestion,
} from '@openmrs/esm-patient-common-lib';
import { useContext } from 'react';
import { useTranslation } from 'react-i18next';
import FormWorkflowContext from '../../context/FormWorkflowContext';
import { useGetEncounter, useGetPatient } from '../../hooks';
import styles from './styles.scss';

interface ReviewedObservation extends AnsweredObservation {
  groupMembers?: Array<AnsweredObservation> | null;
}

const describeObservation = (observation: AnsweredObservation) =>
  `${getObservationQuestion(observation)}: ${getObservationAnswer(observation)}`;

const FormReviewCard = ({ patientUuid }) => {
  const { encounters, editEncounter } = useContext(FormWorkflowContext);
  const patient = useGetPatient(patientUuid);
  const givenName = patient?.name?.[0]?.given?.[0];
  const familyName = patient?.name?.[0]?.family;
  const identifier = patient?.identifier?.[0]?.value;
  const encounterUuid = encounters?.[patientUuid];
  const { encounter } = useGetEncounter(encounterUuid);
  const { t } = useTranslation();

  return (
    <div className={styles.formReviewCard}>
      <Accordion align="start">
        <AccordionItem
          title={
            <>
              <span className={styles.identifier}>{identifier}</span>
              <span className={styles.displayName}>
                {givenName} {familyName}
              </span>
            </>
          }
          className={styles.accordionItem}
        >
          {encounter && encounter?.obs && encounter.obs?.length && (
            <div className={styles.dataField}>
              <ul>
                {encounter.obs
                  .flatMap((obs: ReviewedObservation) => (obs.groupMembers?.length ? obs.groupMembers : [obs]))
                  .map((obs: AnsweredObservation, index: number) => (
                    <li key={index}>{describeObservation(obs)}</li>
                  ))}
              </ul>
            </div>
          )}
          <Button kind="primary" onClick={() => editEncounter(patientUuid)}>
            {t('goToForm', 'Go To Form')}
          </Button>
        </AccordionItem>
      </Accordion>
    </div>
  );
};

export default FormReviewCard;
