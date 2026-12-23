import type {} from '@openmrs/esm-globals';
import * as utils from '@openmrs/esm-utils/mock';
import dayjs from 'dayjs';
import { type ChangeEvent, forwardRef, type InputHTMLAttributes, type ReactNode, useState } from 'react';
import { NEVER } from 'rxjs';
import { vi } from 'vitest';

window.i18next = { ...window.i18next, language: 'en' };

export * from '@openmrs/esm-api/mock';
export * from '@openmrs/esm-config/mock';
export * from '@openmrs/esm-context';
export * from '@openmrs/esm-emr-api/mock';
export * from '@openmrs/esm-expression-evaluator/src/public';
export * from '@openmrs/esm-extensions/mock';
export * from '@openmrs/esm-react-utils/mock';
export * from '@openmrs/esm-state/mock';
export * from '@openmrs/esm-styleguide/mock';
export * from '@openmrs/esm-translations/mock';

export { formatDate, formatDatetime, formatTime, isOmrsDateToday, matchLocale, parseDate } from '@openmrs/esm-utils';

/* esm-globals */

export function setupPaths(config: any) {
  window.openmrsBase = config.apiUrl;
  window.spaBase = config.spaPath;
  window.spaEnv = config.env || 'production';
  window.spaVersion = process.env.BUILD_VERSION ?? 'local';
  window.getOpenmrsSpaBase = () => `${window.spaBase}/`;
}

/* esm-dynamic-loading */
export const importDynamic = vi.fn();

/* esm-error-handling */
export const createErrorHandler = () => vi.fn().mockReturnValue(NEVER);

export const getUserFacingErrorMessage = vi.fn((_error: unknown, fallback: string) => fallback);

export const logError = vi.fn();

export const reportError = vi.fn().mockImplementation((error) => {
  throw error;
});

/* esm-feature-flags */
export const registerFeatureFlags = vi.fn();
export const getFeatureFlag = vi.fn().mockReturnValue(true);
export const subscribeToFeatureFlag = vi.fn((_name: string, callback) => callback(true));

/* esm-navigation */
export { interpolateString, interpolateUrl } from '@openmrs/esm-navigation';
export const navigate = vi.fn();
export const getHistory = vi.fn(() => ['https://o3.openmrs.org/home']);
export const clearHistory = vi.fn();
export const goBackInHistory = vi.fn();

/* esm-offline */
export const areOfflineResourcesCached = vi.fn();
export const getOfflineReadiness = vi.fn();
export const getOfflineProfileStatus = vi.fn();
export const clearOfflineDownloads = vi.fn();
export const useConnectivity = vi.fn().mockReturnValue(true);
export const subscribeConnectivity = vi.fn();

/* esm-styleguide */
export const showNotification = vi.fn();
export const showActionableNotification = vi.fn();
export const showToast = vi.fn();
export const showSnackbar = vi.fn();
export const showModal = vi.fn();

export const LeftNavMenu = vi.fn(() => <div>Left Nav Menu</div>);
export const setLeftNav = vi.fn();
export const unsetLeftNav = vi.fn();
export const ResponsiveWrapper = vi.fn(({ children }) => <>{children}</>);
export const ErrorState = vi.fn(() => <div>Error State</div>);

export const CustomOverflowMenu = vi.fn(({ menuTitle, children }) => (
  <div>
    <button type="button">{menuTitle}</button>
    {children}
  </div>
));
export const CustomOverflowMenuItem = vi.fn(({ itemText, ...props }) => (
  <button role="menuitem" {...props}>
    {itemText}
  </button>
));
export const PatientBannerActionsMenu = vi.fn(() => <div>Patient Banner Actions Menu</div>);
export const PatientBannerContactDetails = vi.fn(() => <div>Patient Banner Contact Details</div>);
interface PatientBannerPatientInfoMockProps {
  patient: fhir4.Patient;
}

const getPatientBannerGender = (gender?: string) => {
  switch (gender?.toLowerCase()) {
    case 'female':
      return 'Female';
    case 'male':
      return 'Male';
    case 'other':
      return 'Other';
    case 'unknown':
      return 'Unknown';
    default:
      return gender;
  }
};

export const PatientBannerPatientInfo = vi.fn(({ patient }: PatientBannerPatientInfoMockProps) => {
  const patientName = utils.getPatientName(patient);
  const gender = getPatientBannerGender(patient.gender);
  const patientAge = patient.birthDate ? utils.age(patient.birthDate) : null;

  return (
    <div>
      <span>{patientName}</span>
      {gender ? <span> {gender}</span> : null}
      {patientAge ? <span> · {patientAge}</span> : null}
      {patient.identifier?.map((identifier) => (
        <span key={identifier.id ?? `${identifier.type?.text}-${identifier.value}`}>
          {' '}
          · {identifier.type?.text} {identifier.value}
        </span>
      ))}
    </div>
  );
});
export const PatientBannerPatientIdentifiers = vi.fn(() => <div>Patient Banner Patient Identifier</div>);
export const PatientBannerToggleContactDetailsButton = vi.fn(() => (
  <div>Patient Banner Toggle Contact Details Button</div>
));
export const PatientPhoto = vi.fn(() => <div>Patient Photo</div>);
export const usePatientPhoto = vi.fn(() => ({
  isLoading: true,
  data: null,
  error: null,
}));

export const ActionMenuButton = vi.fn(({ handler }) => (
  <button type="button" onClick={handler}>
    Action Menu Button
  </button>
));
export const ActionMenuButton2 = vi.fn(({ label, tagContent, icon }) => (
  <button type="button">
    {icon} {tagContent} {label}
  </button>
));
export const ActionMenu = vi.fn(() => <div>Action Menu</div>);
export const WorkspaceContainer = vi.fn(() => <div>Workspace Container</div>);
export const closeWorkspace = vi.fn();
export const launchWorkspace = vi.fn();
export const launchWorkspace2 = vi.fn();
export const launchWorkspaceGroup = vi.fn();
export const closeWorkspaceGroup2 = vi.fn();
export const navigateAndLaunchWorkspace = vi.fn();
export const useWorkspaces = vi.fn();
export const useWorkspace2Context = vi.fn();

interface OpenmrsDatePickerMockProps extends InputHTMLAttributes<HTMLInputElement> {
  isDisabled?: boolean;
  invalid?: boolean;
  invalidText?: ReactNode;
  isInvalid?: boolean;
  isReadOnly?: boolean;
  isRequired?: boolean;
  labelText?: ReactNode;
  maxDate?: Date;
  minDate?: Date;
  onChange?: (date: Date) => void;
  value?: Date | string | null;
}

export const OpenmrsDatePicker = forwardRef<HTMLInputElement, OpenmrsDatePickerMockProps>(
  function OpenmrsDatePickerMock(
    {
      id,
      labelText,
      value,
      onChange,
      invalid,
      isInvalid,
      invalidText,
      isReadOnly,
      isDisabled,
      isRequired,
      maxDate: _maxDate,
      minDate: _minDate,
      required,
      ...props
    },
    ref,
  ) {
    const hasError = Boolean(invalid || isInvalid);

    return (
      <>
        <label htmlFor={id}>{labelText}</label>
        <input
          {...props}
          id={id}
          ref={ref}
          readOnly={isReadOnly}
          disabled={isDisabled ?? props.disabled}
          required={required ?? isRequired}
          type="text"
          value={value ? dayjs(value).format('DD/MM/YYYY') : ''}
          onChange={(evt) => onChange?.(dayjs(evt.target.value).toDate())}
        />
        {hasError && <span>{invalidText}</span>}
      </>
    );
  },
);

export const OpenmrsDateRangePicker = vi.fn(({ id, labelText, value = [], onChange, isInvalid, invalidText }) => {
  const [inputValue, setInputValue] = useState(() => {
    const [start, end] = value;
    const formattedStart = start ? dayjs(start).format('DD/MM/YYYY') : 'dd/mm/yyyy';
    const formattedEnd = end ? dayjs(end).format('DD/MM/YYYY') : 'dd/mm/yyyy';
    return `${formattedStart}–${formattedEnd}`;
  });

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setInputValue(raw);

    const [startStr, endStr] = raw.split('–');
    const start = dayjs(startStr, 'DD/MM/YYYY', true);
    const end = dayjs(endStr, 'DD/MM/YYYY', true);

    if (start.isValid() && end.isValid()) {
      onChange?.([start.toDate(), end.toDate()]);
    }
  };

  return (
    <div>
      <label htmlFor={id}>{labelText}</label>
      <input id={id} type="text" value={inputValue} onChange={handleChange} />
      {isInvalid && <span>{invalidText}</span>}
    </div>
  );
});

/* esm-utils */
export {
  formatPatientName,
  getDefaultsFromConfigSchema,
  getPatientName,
  getPreferredIdentifier,
  preferredIdentifierNames,
  selectPreferredName,
} from '@openmrs/esm-utils';

export const age = vi.fn((arg) => utils.age(arg));

export function isVersionSatisfied() {
  return true;
}
