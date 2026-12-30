import { Button, IconButton } from '@carbon/react';
import { Add, Edit, TrashCan } from '@carbon/react/icons';
import {
  getCoreTranslation,
  isDesktop,
  showModal,
  showSnackbar,
  UserHasAccess,
  useLayoutType,
} from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { deleteRelationship } from '../relationships/relationship.resources';
import { launchFichaFamiliarWorkspace } from '../workspace-utils';

const editPrivilege = 'app:hoja.clinica.fichaFamiliar.editar';

const useButtonSize = () => (isDesktop(useLayoutType()) ? 'md' : 'lg');

interface AddRelationshipButtonProps {
  children: string;
  form: 'contact-list-form' | 'family-relationship-form' | 'other-relationship-form';
  patientUuid: string;
}

export const AddRelationshipButton: React.FC<AddRelationshipButtonProps> = ({ children, form, patientUuid }) => {
  const size = useButtonSize();

  return (
    <UserHasAccess privilege={editPrivilege}>
      <Button onClick={() => launchFichaFamiliarWorkspace(form, { patientUuid })} renderIcon={Add} size={size}>
        {children}
      </Button>
    </UserHasAccess>
  );
};

interface RelationshipActionsProps {
  name: string;
  patientUuid: string;
  relationshipType: string;
  relationshipUuid: string;
}

/** Changes a relationship or removes it, for whoever may do it. */
export const RelationshipActions: React.FC<RelationshipActionsProps> = ({
  name,
  patientUuid,
  relationshipType,
  relationshipUuid,
}) => {
  const { t } = useTranslation();
  const size = useButtonSize();
  const names = { interpolation: { escapeValue: false }, name, relationship: relationshipType };

  const remove = () =>
    showModal('ficha-familiar-removal-modal', {
      explanation: t(
        'removeRelationshipExplanation',
        '{{name}} will no longer appear as “{{relationship}}” of this patient. The person and their clinical record are kept.',
        names,
      ),
      onRemove: async () => {
        await deleteRelationship(relationshipUuid);
        showSnackbar({ kind: 'success', subtitle: name, title: t('relationshipDeleted', 'Relationship removed') });
      },
      title: t('deleteRelationship', 'Remove relationship'),
    });

  return (
    <UserHasAccess privilege={editPrivilege}>
      <IconButton
        align="left"
        kind="ghost"
        label={`${getCoreTranslation('edit')}: ${name}`}
        onClick={() =>
          launchFichaFamiliarWorkspace('relationship-update-form', { patientUuid, relationShipUuid: relationshipUuid })
        }
        size={size}
      >
        <Edit />
      </IconButton>
      <IconButton
        align="left"
        kind="ghost"
        label={`${getCoreTranslation('delete')}: ${name}`}
        onClick={remove}
        size={size}
      >
        <TrashCan />
      </IconButton>
    </UserHasAccess>
  );
};
