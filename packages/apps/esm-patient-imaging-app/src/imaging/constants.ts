import { restBaseUrl } from '@openmrs/esm-framework';

export const clinicalChartPrivilege = 'app:hoja.clinica';
export const imagingPrivilege = 'app:hoja.clinica.imagenes';
export const imagingEditPrivilege = 'app:hoja.clinica.imagenes.editar';
/** Worklist of the imaging service, on the home page. */
export const imagingServicePrivilege = 'app:home.imagenes';
export const imagingServiceEditPrivilege = 'app:home.imagenes.editar';

export const uploadStudiesFormWorkspace = 'upload-studies-form-workspace';
export const linkStudiesFormWorkspace = 'link-studies-form-workspace';
export const assignStudiesFormWorkspace = 'assign-studies-form-workspace';
export const addNewRequestWorkspace = 'add-request-form-workspace';
export const addNewProcedureStepWorkspace = 'add-procedureStep-form-workspace';
export const studyDeleteConfirmationDialog = 'study-delete-confirmation-dialog';
export const seriesDeleteConfirmationDialog = 'series-delete-confirmation-dialog';
export const requestDeleteConfirmationDialog = 'request-delete-confirmation-dialog';
export const procedureSteptDeleteConfirmationDialog = 'procedureStep-delete-confirmation-dialog';
export const studyUnlinkConfirmationDialog = 'study-unlink-confirmation-dialog';
export const studyComparisonDialog = 'link-study-confirmation-dialog';
export const updateProcedureStepStatusDialog = 'update-procedureStep-status-dialog';
export const instancePreviewDialog = 'instance-preview-dialog';
export const rejectExamModal = 'reject-imaging-exam-modal';
export const imagingReportModal = 'imaging-report-modal';
export const imagingReportWorkspace = 'imaging-report-workspace';
export const imagingPageSize = 10;
export const maxUploadImageDataSize = 200000000; // 200MB

export const imagingUrl = restBaseUrl + '/imaging';
export const worklistUrl = restBaseUrl + '/worklist';
