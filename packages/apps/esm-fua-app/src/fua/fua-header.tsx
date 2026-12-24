import { Assessment2Pictogram, PageHeader, PageHeaderContent } from '@openmrs/esm-framework';
import React from 'react';

interface FuaHeaderProps {
  title: string;
}

export const FuaHeader: React.FC<FuaHeaderProps> = ({ title }) => (
  <PageHeader>
    <PageHeaderContent title={title} illustration={<Assessment2Pictogram />} />
  </PageHeader>
);
