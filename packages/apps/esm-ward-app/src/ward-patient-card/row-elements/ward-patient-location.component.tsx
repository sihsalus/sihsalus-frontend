import React from 'react';
import { type InpatientAdmission } from '../../types';

export interface WardPatientIdentifierProps {
  inpatientAdmission: InpatientAdmission;
}

const WardPatientLocation: React.FC<WardPatientIdentifierProps> = ({ inpatientAdmission }) => {
  const locationDisplay = inpatientAdmission?.encounterAssigningToCurrentInpatientLocation?.location?.display;
  return locationDisplay ? <span>{locationDisplay}</span> : null;
};

export default WardPatientLocation;
