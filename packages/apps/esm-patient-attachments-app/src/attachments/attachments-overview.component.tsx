import { Button, ContentSwitcher, DataTableSkeleton, IconSwitch, InlineNotification, Loading } from '@carbon/react';
import { List, Thumbnail_2 } from '@carbon/react/icons';
import {
  AddIcon,
  createAttachment,
  deleteAttachmentPermanently,
  getAttachmentErrorStatus,
  showModal,
  showSnackbar,
  type UploadedFile,
  useAttachments,
  useLayoutType,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import { CardHeader, EmptyState, ErrorState, useAllowedFileExtensions } from '@openmrs/esm-patient-common-lib';
import React, { type DragEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { moduleName } from '../constants';
import { type AttachmentTableData, createGalleryEntry } from '../utils';
import AttachmentPreview from './attachment-preview.component';
import AttachmentsGridOverview from './attachments-grid-overview.component';
import styles from './attachments-overview.scss';
import AttachmentsTableOverview from './attachments-table-overview.component';

interface AttachmentsOverviewProps {
  patientUuid: string;
}

interface SwitchEventHandlersParams {
  index?: number;
  name?: string | number;
  text?: string;
  key?: string | number;
}

type ViewType = 'grid' | 'table';

export function canDisplayCachedAttachments(error: unknown): boolean {
  const status = getAttachmentErrorStatus(error);

  if (status !== undefined) {
    return status === 408 || status === 425 || status === 429 || status >= 500;
  }

  return (
    error instanceof TypeError ||
    (error instanceof Error &&
      (['AbortError', 'NetworkError', 'TimeoutError'].includes(error.name) ||
        /failed to fetch|load failed|network request failed/i.test(error.message)))
  );
}

const AttachmentsOverview: React.FC<AttachmentsOverviewProps> = ({ patientUuid }) => {
  const isTablet = useLayoutType() === 'tablet';
  const { t } = useTranslation(moduleName);
  const session = useSession();
  // The backend may omit sessionId from /session (newer webservices.rest strips
  // it). Cached data still gets isolated per user; when a session id is present
  // it narrows the scope further. Rendering must not depend on sessionId.
  const attachmentCacheScope =
    session?.authenticated && session.user?.uuid
      ? `${session.sessionId ?? 'no-session-id'}:${session.user.uuid}`
      : undefined;
  const canRead = Boolean(attachmentCacheScope && userHasAccess('app:hoja.clinica.adjuntos', session?.user));
  const canEdit = Boolean(attachmentCacheScope && userHasAccess('app:hoja.clinica.adjuntos.editar', session?.user));
  const { data, error, mutate, isValidating, isLoading } = useAttachments(
    patientUuid,
    true,
    canRead,
    attachmentCacheScope,
  );
  const {
    allowedFileExtensions,
    error: attachmentConfigurationError,
    isConfigured: isAttachmentUploadConfigured,
    isLoading: isAttachmentConfigurationLoading,
  } = useAllowedFileExtensions();

  const [attachmentPreview, setAttachmentToPreview] = useState<{
    attachment: AttachmentTableData;
    cacheScope: string;
    patientUuid: string;
  } | null>(null);
  const [view, setView] = useState<ViewType>('grid');
  const isUploaderOpen = useRef(false);

  const headerTitle = t('attachmentsInProperFormat', 'Attachments');
  const attachments = useMemo(() => data.map((item) => createGalleryEntry(item)), [data]);
  const canDisplayCachedData = error ? canDisplayCachedAttachments(error) : true;
  const attachmentToPreview =
    attachmentPreview?.patientUuid === patientUuid && attachmentPreview.cacheScope === attachmentCacheScope
      ? attachmentPreview.attachment
      : null;
  const closeImageOrPdfPreview = useCallback(() => setAttachmentToPreview(null), []);

  useEffect(() => {
    if (
      attachmentPreview &&
      (!canRead ||
        attachmentPreview.patientUuid !== patientUuid ||
        attachmentPreview.cacheScope !== attachmentCacheScope ||
        (error && !canDisplayCachedData))
    ) {
      setAttachmentToPreview(null);
    }
  }, [attachmentCacheScope, attachmentPreview, canDisplayCachedData, canRead, error, patientUuid]);

  const deleteAttachment = useCallback(
    (attachment: AttachmentTableData) => {
      deleteAttachmentPermanently(attachment.id, new AbortController())
        .then(() => {
          mutate();
          showSnackbar({
            title: t('fileDeleted', 'File deleted'),
            subtitle: `${attachment.filename} ${t('successfullyDeleted', 'successfully deleted')}`,
            kind: 'success',
            isLowContrast: true,
          });
        })
        .catch((deleteError) => {
          showSnackbar({
            title: `${attachment.filename} ${t('failedDeleting', "couldn't be deleted")}`,
            subtitle:
              getAttachmentErrorStatus(deleteError) === 403
                ? t('deleteNotAllowed', 'Your user does not have permission to delete attachments.')
                : t('deleteFailed', 'The attachment is still saved. Try again.'),
            kind: 'error',
          });
        });
    },
    [mutate, t],
  );

  const openAttachment = useCallback(
    (attachment: AttachmentTableData) => {
      if (attachment.bytesContentFamily === 'IMAGE' || attachment.bytesContentFamily === 'PDF') {
        if (!attachmentCacheScope) {
          return;
        }
        setAttachmentToPreview({ attachment, cacheScope: attachmentCacheScope, patientUuid });
      } else {
        const anchor = document.createElement('a');
        anchor.setAttribute('href', attachment.src);
        anchor.setAttribute('download', attachment.originalFilename);
        anchor.click();
      }
    },
    [attachmentCacheScope, patientUuid],
  );

  const showAddAttachmentModal = useCallback(() => {
    // Dragging a file over the list calls this many times before the window appears.
    if (!canEdit || isUploaderOpen.current) {
      return;
    }

    if (isAttachmentConfigurationLoading) {
      showSnackbar({
        isLowContrast: true,
        kind: 'info',
        subtitle: t('attachmentConfigurationLoading', 'Loading the permitted attachment types.'),
        title: t('attachmentConfigurationLoadingTitle', 'Checking attachment configuration'),
      });
      return;
    }

    if (attachmentConfigurationError || !isAttachmentUploadConfigured) {
      showSnackbar({
        isLowContrast: true,
        kind: 'error',
        subtitle: t(
          'attachmentUploadUnavailable',
          'No permitted attachment types have been configured. Contact the system administrator.',
        ),
        title: t('attachmentUploadUnavailableTitle', 'Attachment upload unavailable'),
      });
      return;
    }

    isUploaderOpen.current = true;
    const close = showModal(
      'capture-photo-modal',
      {
        saveFile: (file: UploadedFile) => createAttachment(patientUuid, file),
        allowedExtensions: allowedFileExtensions,
        closeModal: () => close(),
        onCompletion: () => mutate(),
        multipleFiles: true,
        collectDescription: true,
      },
      () => {
        isUploaderOpen.current = false;
      },
    );
  }, [
    allowedFileExtensions,
    attachmentConfigurationError,
    canEdit,
    isAttachmentConfigurationLoading,
    isAttachmentUploadConfigured,
    mutate,
    patientUuid,
    t,
  ]);

  const openUploaderOnDrag = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      if (event.dataTransfer.types.includes('Files')) {
        showAddAttachmentModal();
      }
    },
    [showAddAttachmentModal],
  );

  const showDeleteAttachmentModal = useCallback(
    (attachment: AttachmentTableData) => {
      const close = showModal('delete-attachment-modal', {
        attachment: attachment,
        close: () => close(),
        onConfirmation: (attachment) => {
          deleteAttachment(attachment);
          close();
        },
      });
    },
    [deleteAttachment],
  );

  if (!canRead) {
    return null;
  }

  if (isLoading) {
    return <DataTableSkeleton role="progressbar" />;
  }

  if (error && (!attachments.length || !canDisplayCachedData)) {
    return <ErrorState error={error} headerTitle={headerTitle} />;
  }

  if (!attachments.length) {
    return (
      <EmptyState
        displayText={t('attachmentsInLowerCase', 'attachments')}
        headerTitle={headerTitle}
        launchForm={canEdit ? showAddAttachmentModal : undefined}
      />
    );
  }

  return (
    <>
      <div onDragOverCapture={canEdit ? openUploaderOnDrag : undefined} className={styles.overview}>
        <>
          <CardHeader title={headerTitle}>
            <div className={styles.validatingDataIcon}>{isValidating && <Loading withOverlay={false} small />}</div>
            <div className={styles.attachmentHeaderActionItems}>
              <ContentSwitcher
                onChange={(event: SwitchEventHandlersParams) => setView(event.name.toString() as ViewType)}
                selectedIndex={view === 'grid' ? 0 : 1}
                size={isTablet ? 'md' : 'sm'}
              >
                <IconSwitch name="grid" text={t('gridView', 'Grid view')}>
                  <Thumbnail_2 size={16} />
                </IconSwitch>
                <IconSwitch name="table" text={t('tableView', 'Table view')}>
                  <List size={16} />
                </IconSwitch>
              </ContentSwitcher>
              {canEdit ? (
                <>
                  <div className={styles.divider} />
                  <Button kind="ghost" renderIcon={AddIcon} onClick={showAddAttachmentModal}>
                    {t('add', 'Add')}
                  </Button>
                </>
              ) : null}
            </div>
          </CardHeader>
          {error ? (
            <InlineNotification
              hideCloseButton
              kind="warning"
              lowContrast
              style={{ margin: 0, minWidth: '100%' }}
              subtitle={t(
                'staleAttachmentsWarning',
                'The latest attachments could not be loaded. This list may be out of date.',
              )}
              title={t('staleAttachmentsWarningTitle', 'Showing saved attachments')}
            />
          ) : null}
          {view === 'grid' ? (
            <AttachmentsGridOverview attachments={attachments} onOpenAttachment={openAttachment} />
          ) : (
            <AttachmentsTableOverview
              attachments={attachments}
              onDeleteAttachment={canEdit ? showDeleteAttachmentModal : undefined}
              onOpenAttachment={openAttachment}
            />
          )}
        </>
      </div>
      {attachmentToPreview && (
        <AttachmentPreview
          key={attachmentToPreview.id}
          attachmentToPreview={attachmentToPreview}
          onClosePreview={closeImageOrPdfPreview}
          onDeleteAttachment={canEdit ? showDeleteAttachmentModal : undefined}
        />
      )}
    </>
  );
};

export default AttachmentsOverview;
