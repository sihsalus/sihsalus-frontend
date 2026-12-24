import { PageHeader, PageHeaderContent } from '@openmrs/esm-framework';
import React from 'react';
import Illustration from './illustration.component';

interface HeaderProps {
  title: string;
}

const Header: React.FC<HeaderProps> = ({ title }) => (
  <PageHeader>
    <PageHeaderContent illustration={<Illustration />} title={title} />
  </PageHeader>
);

export default Header;
