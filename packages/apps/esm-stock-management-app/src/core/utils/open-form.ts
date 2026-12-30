import { closeWorkspace, launchWorkspace } from '@openmrs/esm-framework';

let openings = 0;

/**
 * Opens a form of the module. When the same form is already open with something typed, the person decides first
 * whether to lose it.
 */
export function openStockForm<T extends object>(workspaceName: string, props: T & { workspaceTitle: string }) {
  closeWorkspace(workspaceName, {
    // The panel may keep the component that was open. A new key makes the form start from the beginning.
    onWorkspaceClose: () => launchWorkspace(workspaceName, { ...props, formKey: ++openings }),
  });
}
