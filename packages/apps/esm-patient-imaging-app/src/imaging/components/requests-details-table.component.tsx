import { OverflowMenuItem, Select, SelectItem, Tag } from '@carbon/react';
import { EventSchedule } from '@carbon/react/icons';
import { isDesktop, launchWorkspace, showModal, useLayoutType } from '@openmrs/esm-framework';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type DicomStudy, type RequestProcedure } from '../../types';
import { addNewProcedureStepWorkspace, imagingPageSize, requestDeleteConfirmationDialog } from '../constants';
import { normalizeRequestStatus } from '../utils/help';
import { useImagingAccess } from '../utils/use-imaging-access';
import { useImagingLabels } from '../utils/use-imaging-labels';
import { type AddNewProcedureStepWorkspaceProps } from '../worklist/add-procedureStep-form.workspace';
import { RowButton, RowMenu, ViewImagesLink } from './imaging-row-actions.component';
import { DetailList, ImagingTable } from './imaging-table.component';
import styles from './imaging-table.scss';
import ProcedureStepList from './procedure-step-list.component';

const requestStatuses = ['scheduled', 'progress', 'completed'];

const statusTagTypes: Record<string, React.ComponentProps<typeof Tag>['type']> = {
  completed: 'green',
  progress: 'blue',
};

export interface RequestProcedureTableProps {
  requests: Array<RequestProcedure>;
  /** The patient's studies, to open the images received for each request. */
  studies?: Array<DicomStudy>;
  patientUuid: string;
}

const RequestProcedureTable: React.FC<RequestProcedureTableProps> = ({ requests, studies, patientUuid }) => {
  const { t } = useTranslation();
  const { canWrite } = useImagingAccess();
  const { priority, requestName, requestStatus } = useImagingLabels();
  const filterSize = isDesktop(useLayoutType()) ? 'sm' : 'lg';
  const [selectedStatus, setSelectedStatus] = useState('');
  const [selectedPriority, setSelectedPriority] = useState('');
  const hasFilters = requests.length > imagingPageSize;
  // A filter that can no longer be seen must not keep hiding requests.
  const statusFilter = hasFilters ? selectedStatus : '';
  const priorityFilter = hasFilters ? selectedPriority : '';

  const priorities = useMemo(() => [...new Set(requests.map(getPriority))].filter(Boolean), [requests]);
  const studiesByUid = useMemo(
    () => new Map((studies ?? []).map((study) => [study.studyInstanceUID, study])),
    [studies],
  );
  const matchingRequests = useMemo(
    () =>
      requests
        .filter(
          (request) =>
            (!statusFilter || normalizeRequestStatus(request.status) === statusFilter) &&
            (!priorityFilter || getPriority(request) === priorityFilter),
        )
        .sort((a, b) => b.id - a.id),
    [requests, statusFilter, priorityFilter],
  );

  const launchScheduleWorkspace = (request: RequestProcedure) =>
    launchWorkspace<AddNewProcedureStepWorkspaceProps>(addNewProcedureStepWorkspace, { patientUuid, request });

  const launchDeleteRequestDialog = (requestId: number) => {
    const dispose = showModal(requestDeleteConfirmationDialog, {
      closeDeleteModal: () => dispose(),
      requestId,
      patientUuid,
    });
  };

  return (
    <>
      {hasFilters && (
        <div className={styles.filters}>
          <Select
            hideLabel
            id="imaging-request-status"
            labelText={t('statusFilter', 'Status filter')}
            onChange={(event) => setSelectedStatus(event.target.value)}
            size={filterSize}
            value={statusFilter}
          >
            <SelectItem text={t('allStatuses', 'All statuses')} value="" />
            {requestStatuses.map((status) => (
              <SelectItem key={status} text={requestStatus(status)} value={status} />
            ))}
          </Select>
          <Select
            hideLabel
            id="imaging-request-priority"
            labelText={t('priorityFilter', 'Priority filter')}
            onChange={(event) => setSelectedPriority(event.target.value)}
            size={filterSize}
            value={priorityFilter}
          >
            <SelectItem text={t('allPriorities', 'All priorities')} value="" />
            {priorities.map((value) => (
              <SelectItem key={value} text={priority(value)} value={value} />
            ))}
          </Select>
        </div>
      )}
      {matchingRequests.length ? (
        <ImagingTable
          key={`${statusFilter}:${priorityFilter}`}
          columns={[
            { key: 'exam', header: t('exam', 'Exam'), render: requestName },
            {
              key: 'priority',
              header: t('priority', 'Priority'),
              render: (request) =>
                getPriority(request) === 'stat' ? (
                  <Tag size="sm" type="red">
                    {priority(request.priority)}
                  </Tag>
                ) : (
                  priority(request.priority)
                ),
            },
            {
              key: 'status',
              header: t('status', 'Status'),
              render: (request) => (
                <Tag size="sm" type={statusTagTypes[normalizeRequestStatus(request.status)] ?? 'gray'}>
                  {requestStatus(request.status)}
                </Tag>
              ),
            },
            {
              key: 'requestingPhysician',
              header: t('requestingPhysician', 'Requested by'),
              collapsible: true,
              render: (request) => request.requestingPhysician,
            },
            {
              key: 'accessionNumber',
              header: t('accessionNumber', 'Request number'),
              collapsible: true,
              noWrap: true,
              render: (request) => request.accessionNumber,
            },
          ]}
          getId={(request) => request.id}
          getName={requestName}
          items={matchingRequests}
          label={t('requests', 'Requests')}
          renderActions={(request) => {
            const name = requestName(request);
            const study = studiesByUid.get(request.studyInstanceUID);
            const isAnswered = !!study || normalizeRequestStatus(request.status) === 'completed';

            return (
              <>
                {study && (
                  <ViewImagesLink
                    name={name}
                    orthancConfiguration={study.orthancConfiguration}
                    studyInstanceUID={study.studyInstanceUID}
                  />
                )}
                {canWrite && !isAnswered && (
                  <RowButton name={name} onClick={() => launchScheduleWorkspace(request)} renderIcon={EventSchedule}>
                    {t('scheduleExam', 'Schedule')}
                  </RowButton>
                )}
                <RowMenu name={name}>
                  {canWrite && isAnswered && (
                    <OverflowMenuItem
                      className={styles.menuItem}
                      itemText={t('scheduleExamAgain', 'Schedule again')}
                      onClick={() => launchScheduleWorkspace(request)}
                    />
                  )}
                  {canWrite && (
                    <OverflowMenuItem
                      className={styles.menuItem}
                      isDelete
                      itemText={t('removeRequest', 'Delete request')}
                      onClick={() => launchDeleteRequestDialog(request.id)}
                    />
                  )}
                </RowMenu>
              </>
            );
          }}
          renderDetails={(request) => (
            <>
              <ProcedureStepList requestProcedure={request} />
              <DetailList
                items={[
                  { label: t('studyInstanceUID', 'Study UID'), value: request.studyInstanceUID },
                  { label: t('imagingServer', 'Imaging server'), value: request.orthancConfiguration.orthancBaseUrl },
                ]}
              />
            </>
          )}
        />
      ) : (
        <p className={styles.noMatches}>{t('noMatchingRequests', 'No request matches the filters.')}</p>
      )}
    </>
  );
};

function getPriority(request: RequestProcedure) {
  return (request.priority ?? '').trim().toLowerCase();
}

export default RequestProcedureTable;
