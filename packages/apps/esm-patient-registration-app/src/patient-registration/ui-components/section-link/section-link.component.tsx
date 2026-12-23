import { Link } from '@carbon/react';
import { type ReactNode } from 'react';

import { scrollIntoView } from '../../patient-registration-utils';

interface SectionLinkProps {
  children: ReactNode;
  sectionId: string;
}

/** Link to another section of the form. It does not touch the address, which would ask to leave the page. */
export const SectionLink: React.FC<SectionLinkProps> = ({ children, sectionId }) => (
  <Link
    href={`#${sectionId}`}
    onClick={(event: React.MouseEvent) => {
      event.preventDefault();
      scrollIntoView(sectionId);
    }}
  >
    {children}
  </Link>
);
