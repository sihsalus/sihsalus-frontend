import { type SectionDefinition } from '../../config-schema';

import { ContactSection } from './contact/contact-section.component';
import { DeathInfoSection } from './death-info/death-info-section.component';
import { DemographicsSection } from './demographics/demographics-section.component';
import { PossibleDuplicates } from './demographics/possible-duplicates.component';
import { FiliationSection } from './filiation-section.component';
import { GenericSection } from './generic-section.component';
import { InsuranceSection } from './insurance/insurance-section.component';
import { PatientInformant } from './patient-relationships/patient-informant.component';
import { RelationshipsSection } from './patient-relationships/relationships-section.component';

export interface SectionProps {
  sectionDefinition: SectionDefinition;
}

export function Section({ sectionDefinition }: SectionProps) {
  switch (sectionDefinition.id) {
    case 'demographics':
      return (
        <>
          <DemographicsSection fields={sectionDefinition.fields} />
          <PossibleDuplicates />
        </>
      );
    case 'death':
      return <DeathInfoSection fields={sectionDefinition.fields} />;
    case 'responsiblePerson':
      return (
        <>
          {sectionDefinition.fields.length ? <GenericSection sectionDefinition={sectionDefinition} /> : null}
          <PatientInformant />
          <RelationshipsSection defaultNewRelationship />
        </>
      );
    case 'relationships':
      return <RelationshipsSection />;
    case 'filiation':
      return <FiliationSection sectionDefinition={sectionDefinition} />;
    case 'contact':
      return <ContactSection sectionDefinition={sectionDefinition} />;
    case 'insurance':
      return <InsuranceSection sectionDefinition={sectionDefinition} />;
    default:
      return <GenericSection sectionDefinition={sectionDefinition} />;
  }
}
