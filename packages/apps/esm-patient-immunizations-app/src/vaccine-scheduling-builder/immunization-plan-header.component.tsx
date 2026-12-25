import { PageHeader, PageHeaderContent } from '@openmrs/esm-framework';
import React from 'react';
import ImmunizationIllustration from './immunization-plan-illustration.component';

interface ImmunizationPlanHeaderProps {
  title: string;
}

const ImmunizationPlanHeader: React.FC<ImmunizationPlanHeaderProps> = ({ title }) => (
  <PageHeader data-testid="immunization-plan-header">
    <PageHeaderContent illustration={<ImmunizationIllustration />} title={title} />
  </PageHeader>
);

export default ImmunizationPlanHeader;
