import MedicationsSummary from './medications-summary.component';

export interface RootMedicationSummaryProps {
  patient: fhir4.Patient;
}

export default function RootMedicationSummary({ patient }: RootMedicationSummaryProps) {
  return (
    <div>
      <MedicationsSummary patient={patient} />
    </div>
  );
}
