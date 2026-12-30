import {
  ActionMenuButton2,
  closeWorkspaceGroup2,
  launchWorkspace2,
  showModal,
  useWorkspace2Context,
} from '@openmrs/esm-framework';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ComponentType, useSyncExternalStore } from 'react';
import { renderWithSwr } from 'test-utils';
import { vi } from 'vitest';
import PatientDischargeSideRailIcon from '../src/action-menu-buttons/discharge-workspace-siderail.component';
import PatientTransferAndSwapSiderailIcon from '../src/action-menu-buttons/transfer-workspace-siderail.component';
import routes from '../src/routes.json';
import DefaultWardView from '../src/ward-view/default-ward/default-ward-view.component';
import AdmissionRequestsWorkspace from '../src/ward-workspace/admission-request-workspace/admission-requests.workspace';
import AdmitPatientFormWorkspace from '../src/ward-workspace/admit-patient-form-workspace/admit-patient-form.workspace';
import CancelAdmissionRequestWorkspace from '../src/ward-workspace/cancel-admission-request-workspace/cancel-admission-request.workspace';
import WardPatientCancelAdmissionRequestWorkspace from '../src/ward-workspace/cancel-admission-request-workspace/ward-patient-cancel-admission-request.workspace';
import CreateAdmissionEncounterWorkspace from '../src/ward-workspace/create-admission-encounter/create-admission-encounter.workspace';
import WardPatientWorkspace from '../src/ward-workspace/patient-details/ward-patient.workspace';
import WardPatientActionButton from '../src/ward-workspace/patient-details/ward-patient-action-button.component';
import PatientDischargeWorkspace from '../src/ward-workspace/patient-discharge/patient-discharge.workspace';
import PatientTransferAndSwapWorkspace from '../src/ward-workspace/patient-transfer-bed-swap/patient-transfer-swap.workspace';
import PatientTransferRequestWorkspace from '../src/ward-workspace/patient-transfer-request-workspace/patient-transfer-request.workspace';
import DeleteNoteModal from '../src/ward-workspace/ward-patient-notes/history/delete-note.modal';
import NoteHistoryModal from '../src/ward-workspace/ward-patient-notes/history/note-history.modal';
import WardPatientNotesWorkspace from '../src/ward-workspace/ward-patient-notes/notes.workspace';
import WardPatientNotesActionButton from '../src/ward-workspace/ward-patient-notes/notes-action-button.component';

// biome-ignore lint/suspicious/noExplicitAny: each panel has props of its own, which only the framework puts together
type Panel = ComponentType<any>;

/** The search of another module. Here it is enough to write who is looked for. It also starts the visit of anybody. */
const PatientSearch: Panel = ({ launchChildWorkspace, windowProps, workspaceProps }) => (
  <form
    onSubmit={(event) => {
      event.preventDefault();
      const patientUuid = new FormData(event.currentTarget).get('patient');
      void workspaceProps.onPatientSelected(patientUuid, null, launchChildWorkspace);
    }}
  >
    <input aria-label="Search patient" name="patient" />
    <button
      onClick={() =>
        void launchChildWorkspace(windowProps.startVisitWorkspaceName, windowProps.startVisitWorkspaceProps)
      }
      type="button"
    >
      Start their visit
    </button>
  </form>
);

/** The form of another module that starts a visit. Here it only says what is already decided about it. */
const VisitForm: Panel = ({ closeWorkspace, launchChildWorkspace, workspaceProps }) => (
  <>
    <p>{`Visit of type ${workspaceProps.requiredVisitTypeUuid} in ${workspaceProps.requiredVisitLocation?.display ?? 'a service to be chosen'}`}</p>
    <button
      onClick={() => void launchChildWorkspace(workspaceProps.companionPersonSearchWorkspaceName, {})}
      type="button"
    >
      Search companion
    </button>
    <button
      onClick={() => void launchChildWorkspace(workspaceProps.companionPersonRegistrationWorkspaceName, {})}
      type="button"
    >
      Register companion
    </button>
    <button
      onClick={async () => {
        await workspaceProps.onVisitStarted();
        await closeWorkspace();
      }}
      type="button"
    >
      Save visit
    </button>
  </>
);

const CompanionSearch: Panel = () => <p>People who can come with the patient</p>;
const CompanionRegistration: Panel = () => <p>New person who comes with the patient</p>;

/** The vital signs form of another module. Here it only says whose they are and where they are taken. */
const VitalSignsForm: Panel = ({ workspaceProps: { locationUuid, patientUuid } }) => (
  <p>{`${patientUuid} on ${locationUuid}`}</p>
);

/** What the ward opens, by the name that it has in the routes of the app. */
export const wardPanels: Record<string, Panel> = {
  'admission-requests-workspace': AdmissionRequestsWorkspace,
  'admit-patient-form-workspace': AdmitPatientFormWorkspace,
  'cancel-admission-request-workspace': CancelAdmissionRequestWorkspace,
  'create-admission-encounter-workspace': CreateAdmissionEncounterWorkspace,
  'patient-discharge-workspace': PatientDischargeWorkspace,
  'transfer-elsewhere-workspace': PatientTransferRequestWorkspace,
  'ward-app-patient-search-workspace': PatientSearch,
  'ward-app-start-visit-workspace': VisitForm,
  'ward-app-visit-companion-registration-workspace': CompanionRegistration,
  'ward-app-visit-companion-search-workspace': CompanionSearch,
  'ward-patient-cancel-admission-request-workspace': WardPatientCancelAdmissionRequestWorkspace,
  'ward-patient-notes-workspace': WardPatientNotesWorkspace,
  'ward-patient-transfer-swap-workspace': PatientTransferAndSwapWorkspace,
  'ward-patient-vitals-workspace': VitalSignsForm,
  'ward-patient-workspace': WardPatientWorkspace,
};

export const wardModals: Record<string, Panel> = {
  'delete-note-modal': DeleteNoteModal,
  'note-history-modal': NoteHistoryModal,
};

const patientMenu: Array<Panel> = [
  WardPatientActionButton,
  WardPatientNotesActionButton,
  PatientTransferAndSwapSiderailIcon,
  PatientDischargeSideRailIcon,
];

interface Opened {
  name: string;
  props: object | null;
}

interface Workspaces {
  /** What every panel about the same patient shares. Their menu is there for as long as they are. */
  groupProps: object | null;
  modal: Opened | null;
  /** The panel that was opened and those that it opened, the last of them in front. */
  panels: Array<Opened>;
  windowProps: object | null;
}

const nothingOpen: Workspaces = { groupProps: null, modal: null, panels: [], windowProps: null };
let workspaces = nothingOpen;
let redraw = () => {};

const change = (changes: Partial<Workspaces>) => {
  workspaces = { ...workspaces, ...changes };
  redraw();
};

const findWindow = (name: string) => routes.workspaces2.find((workspace) => workspace.name === name)?.window;

const openChild = async (name: string, props: object) => {
  const parent = workspaces.panels.at(-1).name;

  if (findWindow(name) !== findWindow(parent)) {
    throw new Error(`${name} does not belong to the window of ${parent}`);
  }

  change({ panels: [...workspaces.panels, { name, props }] });
  return true;
};

const listen = (listener: () => void) => {
  redraw = listener;
  return () => {
    redraw = () => {};
  };
};

/** Does with the panels, the menu of a patient and the modals what the framework does with them. */
function WorkspaceContainer() {
  const { groupProps, modal, panels, windowProps } = useSyncExternalStore(listen, () => workspaces);
  const Modal = wardModals[modal?.name];

  return (
    <>
      {groupProps ? (
        <nav aria-label="Patient menu">
          {patientMenu.map((MenuButton) => (
            <MenuButton groupProps={groupProps} key={MenuButton.name} />
          ))}
        </nav>
      ) : null}
      {panels.map(({ name, props }, index) => {
        const PanelContent = wardPanels[name];

        return (
          <aside aria-label={name} hidden={index < panels.length - 1} key={name}>
            {PanelContent ? (
              <PanelContent
                closeWorkspace={async () => {
                  change({ panels: workspaces.panels.slice(0, index) });
                  return true;
                }}
                groupProps={groupProps}
                launchChildWorkspace={openChild}
                windowProps={windowProps}
                workspaceProps={props}
              />
            ) : null}
          </aside>
        );
      })}
      {Modal ? (
        <div role="dialog">
          <Modal {...modal.props} />
        </div>
      ) : null}
    </>
  );
}

/** Draws a ward with everything that can be opened from it. Its server has to be started before. */
export function renderWard(View: ComponentType = DefaultWardView) {
  workspaces = nothingOpen;

  vi.mocked(launchWorkspace2).mockImplementation(async (name, props, windowProps, groupProps) => {
    change({ groupProps: groupProps ?? null, panels: [{ name, props }], windowProps });
    return true;
  });
  vi.mocked(closeWorkspaceGroup2).mockImplementation(async () => {
    change({ groupProps: null, panels: [] });
    return true;
  });
  vi.mocked(useWorkspace2Context).mockImplementation(
    () => ({ launchChildWorkspace: openChild }) as unknown as ReturnType<typeof useWorkspace2Context>,
  );
  vi.mocked(ActionMenuButton2).mockImplementation(({ label, workspaceToLaunch: { workspaceName, windowProps } }) => (
    <button onClick={() => change({ panels: [{ name: workspaceName, props: {} }], windowProps })} type="button">
      {label}
    </button>
  ));
  vi.mocked(showModal).mockImplementation((name, props) => {
    change({ modal: { name, props } });
    return () => change({ modal: null });
  });

  return renderWithSwr(
    <>
      <main>
        <View />
      </main>
      <WorkspaceContainer />
    </>,
  );
}

/** The panel in front, or nothing when there is none. */
export const getPanel = () => {
  const panel = screen.queryByRole('complementary');
  return panel && within(panel);
};

export const waitForPanelToClose = () => waitFor(() => expect(getPanel()).toBeNull());

/** Presses a button of the panel in front, as soon as it can be pressed. */
export async function press(name: string) {
  const button = await waitFor(() => {
    const found = getPanel().getByRole('button', { name });
    expect(found).toBeEnabled();
    return found;
  });
  await userEvent.click(button);
}

export const choose = async (option: string) => userEvent.click(await getPanel().findByRole('radio', { name: option }));

export const write = async (field: string, text: string) =>
  userEvent.type(await getPanel().findByRole('textbox', { name: field }), text);

/** The card of a patient of the ward, with their bed if they have one. */
export const getCard = (name: string) => within(screen.getByRole('main')).getByRole('button', { name }).closest('li');

export async function findCard(name: string) {
  await within(screen.getByRole('main')).findByRole('button', { name });
  return getCard(name);
}

/** What a list of facts says about one of them. */
export const readFact = (list: HTMLElement, name: string) =>
  within(list).getByText(name, { selector: 'dt' }).nextElementSibling.textContent;

/** Opens a patient from their card and, if one is given, an item of their menu. */
export async function openPatient(name: string, menuItem?: string) {
  await userEvent.click(await within(screen.getByRole('main')).findByRole('button', { name }));
  if (menuItem) {
    await userEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: menuItem }));
  }
}

/** Opens the requests for the ward and, from the one of a patient, something that can be done with it. */
export async function openRequest(name: string, action: string) {
  await userEvent.click(await screen.findByRole('button', { name: 'Review requests' }));
  const request = getPanel().getByText(name).closest('li');
  await userEvent.click(within(request).getByRole('button', { name: action }));
}

/** Looks for a patient to add them to the ward. */
export async function findPatient(uuid: string) {
  await userEvent.click(await screen.findByRole('button', { name: 'Add patient to ward' }));
  await userEvent.type(getPanel().getByRole('textbox', { name: 'Search patient' }), `${uuid}{Enter}`);
}
