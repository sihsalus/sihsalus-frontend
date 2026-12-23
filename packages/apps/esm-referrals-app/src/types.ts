export interface Referral {
  uuid: string;
  patientUuid: string | null;
  patientName: string | null;
  patientIdentifier: string | null;
  date: string | null;
  type: string | null;
  reason: string | null;
  destination: string | null;
  destinationCode: string | null;
  specialty: string | null;
  counterReferralResponse: string | null;
  counterReferralCondition: string | null;
}
