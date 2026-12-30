import { openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import useSWR from 'swr';
import { type ImmunizationWidgetConfigObject, type OpenmrsConcept } from '../types/fhir-immunization-domain';

export function useImmunizationsConceptSet(config: ImmunizationWidgetConfigObject) {
  const conceptRepresentation =
    'custom:(uuid,display,answers:(uuid,display),setMembers:(uuid,display),conceptMappings:(conceptReferenceTerm:(conceptSource:(name),code)))';

  const { data, error, isLoading } = useSWR<{ data: { results: Array<OpenmrsConcept> } }, Error>(
    `${restBaseUrl}/concept?references=${config.immunizationConceptSet}&v=${conceptRepresentation}`,
    openmrsFetch,
  );
  const conceptSet = data?.data?.results?.[0];
  const answers = getImmunizationConceptAnswers(conceptSet, config.supplementalVaccines);

  return {
    immunizationsConceptSet: {
      ...(conceptSet ?? {
        uuid: config.immunizationConceptSet,
        display: 'Configured immunizations',
      }),
      answers,
    },
    selectableVaccines: getSelectableVaccines(conceptSet, config.supplementalVaccines),
    error,
    isLoading,
  };
}

/**
 * The answers of the content question are the vaccines to register. Its set members are
 * pharmacy products, kept only to name records that already reference them.
 */
export function getSelectableVaccines(
  conceptSet: OpenmrsConcept | undefined,
  supplementalVaccines: ImmunizationWidgetConfigObject['supplementalVaccines'],
) {
  return getImmunizationConceptAnswers(
    conceptSet?.answers?.length ? { ...conceptSet, setMembers: [] } : conceptSet,
    supplementalVaccines,
  );
}

export function getImmunizationConceptAnswers(
  conceptSet: OpenmrsConcept | undefined,
  supplementalVaccines: ImmunizationWidgetConfigObject['supplementalVaccines'],
) {
  const supplementalAnswers = supplementalVaccines?.map((vaccine) => ({
    uuid: vaccine.uuid,
    display: vaccine.display,
  }));
  const answersByUuid = new Map(
    [...(conceptSet?.answers ?? []), ...(conceptSet?.setMembers ?? []), ...(supplementalAnswers ?? [])].map(
      (answer) => [answer.uuid, answer],
    ),
  );

  return Array.from(answersByUuid.values());
}
