import { Link, RadioButton, RadioButtonGroup, Select, SelectItem } from '@carbon/react';
import { Launch } from '@carbon/react/icons';
import React from 'react';
import { Controller, useFormContext, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { AttentionFormValues } from './attention-form.types';
import { type Destination, destinationTexts, type ExitCondition } from './attention-note';
import styles from './exit-fields.scss';
import NoteTextField from './note-text-field.component';
import { useNoteLabels } from './useNoteLabels';

const destinations = Object.keys(destinationTexts) as Array<Destination>;
const dischargeConditions: Array<ExitCondition> = ['cured', 'improved', 'notTreated'];

/** Whoever goes on with the care outside the service takes these instructions. */
const destinationsWithInstructions: Array<Destination> = ['discharge', 'voluntaryDischarge', 'referral'];

export function hasInstructions(destination: Destination | '') {
  return destinationsWithInstructions.some((other) => other === destination);
}

interface ExitFieldsProps {
  isLocked: boolean;
  patientUuid: string;
}

/** Whether the patient stays in the emergency service and, if they leave, where they go and how they are. */
const ExitFields: React.FC<ExitFieldsProps> = ({ isLocked, patientUuid }) => {
  const { t } = useTranslation();
  const labels = useNoteLabels();
  const { control, formState, register } = useFormContext<AttentionFormValues>();
  const [isLeaving, destination] = useWatch({ control, name: ['isLeaving', 'destination'] });

  const hints: Partial<Record<Destination, string>> = {
    hospitalization: t('hospitalizationHint', 'El ingreso se registra en Hospitalización.'),
    referral: t('referralHint', 'Llene antes la hoja de referencia.'),
    voluntaryDischarge: t('voluntaryDischargeHint', 'El paciente o su responsable firma la hoja de retiro voluntario.'),
    death: t('deathHint', 'Después de guardar, registre el fallecimiento en la historia clínica.'),
  };

  return (
    <>
      <Controller
        control={control}
        name="isLeaving"
        render={({ field }) => (
          <RadioButtonGroup
            disabled={isLocked}
            legendText={t('whatIsNext', '¿Qué sigue?')}
            name="emergency-note-next-step"
            onChange={(nextStep) => field.onChange(nextStep === 'leaves')}
            orientation="vertical"
            valueSelected={field.value ? 'leaves' : 'stays'}
          >
            <RadioButton labelText={t('staysInEmergency', 'Sigue en emergencia')} value="stays" />
            <RadioButton labelText={t('leavesEmergency', 'Sale de emergencia')} value="leaves" />
          </RadioButtonGroup>
        )}
      />
      {isLeaving && (
        <>
          <div className={styles.pair}>
            <Select
              disabled={isLocked}
              id="emergency-note-destination"
              invalid={Boolean(formState.errors.destination)}
              invalidText={t('chooseDestination', 'Elija el destino.')}
              labelText={labels.texts.destination}
              {...register('destination', { required: true })}
            >
              <SelectItem text={t('chooseOption', 'Elija una opción')} value="" />
              {destinations.map((name) => (
                <SelectItem key={name} text={labels.destinations[name]} value={name} />
              ))}
            </Select>
            {destination === 'discharge' && (
              <Select
                disabled={isLocked}
                id="emergency-note-condition"
                invalid={Boolean(formState.errors.condition)}
                invalidText={t('chooseExitCondition', 'Elija la condición.')}
                labelText={labels.exitCondition}
                {...register('condition', { required: true })}
              >
                <SelectItem text={t('chooseOption', 'Elija una opción')} value="" />
                {dischargeConditions.map((name) => (
                  <SelectItem key={name} text={labels.exitConditions[name]} value={name} />
                ))}
              </Select>
            )}
          </div>
          {destination && hints[destination] && (
            <div className={styles.hint}>
              <p>{hints[destination]}</p>
              {destination === 'referral' && (
                <Link
                  href={`${globalThis.getOpenmrsSpaBase()}patient/${patientUuid}/chart/consulta-externa?tab=referral`}
                  rel="noopener noreferrer"
                  renderIcon={Launch}
                  target="_blank"
                >
                  {t('openReferralForm', 'Abrir la hoja de referencia')}
                </Link>
              )}
            </div>
          )}
          {destination === 'referral' && (
            <NoteTextField
              name="referralFacility"
              readOnly={isLocked}
              requiredText={t('writeReferralFacility', 'Escriba el establecimiento.')}
              rows={1}
            />
          )}
          {hasInstructions(destination) && (
            <NoteTextField
              helperText={t('dischargeInstructionsHelp', 'Medicamentos, cuidados, signos de alarma y control.')}
              isOptional={destination !== 'discharge'}
              name="dischargeInstructions"
              readOnly={isLocked}
              requiredText={
                destination === 'discharge'
                  ? t('writeDischargeInstructions', 'Escriba las indicaciones de alta.')
                  : undefined
              }
            />
          )}
        </>
      )}
    </>
  );
};

export default ExitFields;
