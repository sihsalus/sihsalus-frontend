import {
  imagingReportModal,
  imagingReportWorkspace,
  imagingServiceEditPrivilege,
  imagingServicePrivilege,
  rejectExamModal,
} from './imaging/constants';
import routes from './routes.json';

type Registration = { name: string; privileges?: string };

const getPrivilege = (registrations: Array<Registration>, name: string) =>
  registrations.find((registration) => registration.name === name)?.privileges;

describe('imaging service routes', () => {
  it('opens the page from its entry in the menu of the home page', () => {
    const page = routes.extensions.find(({ name }) => name === 'imaging-dashboard');
    const link = routes.extensions.find(({ name }) => name === 'imaging-dashboard-link');

    expect(link).toMatchObject({ slot: 'homepage-dashboard-slot', meta: { name: 'imaging', slot: page?.slot } });
  });

  it('asks for the privilege of the service to read, and for the one to attend exams to write', () => {
    expect(getPrivilege(routes.extensions, 'imaging-dashboard')).toBe(imagingServicePrivilege);
    expect(getPrivilege(routes.extensions, 'imaging-dashboard-link')).toBe(imagingServicePrivilege);
    expect(getPrivilege(routes.modals, imagingReportModal)).toBe(imagingServicePrivilege);
    expect(getPrivilege(routes.modals, rejectExamModal)).toBe(imagingServiceEditPrivilege);
    expect(getPrivilege(routes.workspaces2, imagingReportWorkspace)).toBe(imagingServiceEditPrivilege);
  });
});
