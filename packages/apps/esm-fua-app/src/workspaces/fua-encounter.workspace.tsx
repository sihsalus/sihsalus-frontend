import { InlineLoading } from '@carbon/react';
import { useConfig, Workspace2 } from '@openmrs/esm-framework';
import {
  type DefaultPatientWorkspaceProps,
  type PatientWorkspace2DefinitionProps,
  useVisitOrOfflineVisit,
} from '@openmrs/esm-patient-common-lib';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { PatientFuaViewer } from '../components/fua-html-viewer.component';
import type { Config } from '../config-schema';
import { fuaReadPrivilege } from '../constant';

interface LegacyFuaEncounterWorkspaceProps extends DefaultPatientWorkspaceProps {
  encounterUuid?: string;
  visitUuid?: string;
}

type Workspace2FuaEncounterWorkspaceProps = PatientWorkspace2DefinitionProps<
  {
    encounterUuid?: string;
    visitUuid?: string;
  },
  object
>;

type FuaEncounterWorkspaceProps = LegacyFuaEncounterWorkspaceProps | Workspace2FuaEncounterWorkspaceProps;

function isWorkspace2Props(props: FuaEncounterWorkspaceProps): props is Workspace2FuaEncounterWorkspaceProps {
  return 'groupProps' in props && 'workspaceProps' in props;
}

const FuaEncounterWorkspaceContent: React.FC<FuaEncounterWorkspaceProps> = (props) => {
  const { t } = useTranslation();
  const config = useConfig<Config>();

  const patientUuid = isWorkspace2Props(props) ? props.groupProps?.patientUuid : props.patientUuid;
  const visitUuid = isWorkspace2Props(props) ? props.workspaceProps?.visitUuid : props.visitUuid;
  const { currentVisit, activeVisit, isLoading } = useVisitOrOfflineVisit(patientUuid);
  const content = isLoading ? (
    <InlineLoading description={t('loadingFuaDocument', 'Cargando documento FUA...')} />
  ) : (
    <PatientFuaViewer
      patientUuid={patientUuid}
      visitUuid={visitUuid ?? currentVisit?.uuid ?? activeVisit?.uuid}
      basePath={config.fuaApiBasePath}
    />
  );

  if (isWorkspace2Props(props)) {
    return <Workspace2 title={t('viewFua', 'Ver FUA')}>{content}</Workspace2>;
  }

  return content;
};

const FuaEncounterWorkspace: React.FC<FuaEncounterWorkspaceProps> = (props) => (
  <RequirePrivilege privilege={fuaReadPrivilege}>
    <FuaEncounterWorkspaceContent {...props} />
  </RequirePrivilege>
);

export default FuaEncounterWorkspace;
