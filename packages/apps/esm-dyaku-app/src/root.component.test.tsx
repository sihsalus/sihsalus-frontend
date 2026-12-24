import { navigate, UserHasAccess } from '@openmrs/esm-framework';
import { render, screen, waitFor } from '@testing-library/react';

import RootComponent from './root.component';

vi.mock('./dyaku-patients/dyaku-patient-search.component', () => ({ default: () => <div>MINSA search</div> }));

const mockUserHasAccess = vi.mocked(UserHasAccess);

it('sends home anyone who opens the address without the administration privilege', async () => {
  mockUserHasAccess.mockImplementation(({ fallback }) => <>{fallback}</>);
  render(<RootComponent />);

  await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/spa/home' }));
  expect(screen.queryByText('MINSA search')).not.toBeInTheDocument();
  expect(mockUserHasAccess.mock.calls[0][0]).toMatchObject({ privilege: 'app:administracionSistema' });
});
