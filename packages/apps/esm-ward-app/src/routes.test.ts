import { wardModals, wardPanels } from '../test-utils/render-ward';
import { wardEditPrivilege, wardPrivilege } from './constant';
import routes from './routes.json';

/** What somebody who can only look at the wards may open. */
const readOnly = [
  'admission-requests-workspace',
  'note-history-modal',
  'ward-patient-clinical-forms-workspace',
  'ward-patient-workspace',
];

describe('What can be opened from a ward', () => {
  it('is registered under the name with which it is opened', () => {
    const names = [...routes.workspaces2, ...routes.modals].map(({ name }) => name);

    expect(names).toEqual(expect.arrayContaining([...Object.keys(wardPanels), ...Object.keys(wardModals)]));
  });

  it.each([...routes.workspaces2, ...routes.modals])('asks for the permission that $name needs', (opened) => {
    expect([opened.privileges].flat()).toEqual(
      readOnly.includes(opened.name) ? [wardPrivilege] : expect.arrayContaining([wardEditPrivilege]),
    );
  });

  it.each(routes.workspaceGroups2)('does not outlive the ward when it is in the group $name', ({ scopePattern }) => {
    const findWard = (address: string) => new RegExp(scopePattern).exec(address)?.[1];

    // The framework closes a group as soon as what its pattern captures changes, or when it captures nothing.
    expect(findWard('/openmrs/spa/home/ward/medicine')).toBe('medicine');
    expect(findWard('/openmrs/spa/home/ward/surgery')).toBe('surgery');
    expect(findWard('/openmrs/spa/home/ward')).toBeUndefined();
  });
});
