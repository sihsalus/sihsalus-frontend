import { UserHasAccess } from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';
import Root from './root.component';

vi.mock('./imaging-service.component', () => ({ default: () => <p>Worklist</p> }));

const mockUserHasAccess = vi.mocked(UserHasAccess);

describe('imaging service page', () => {
  it('opens for those who have the privilege of the service', () => {
    mockUserHasAccess.mockImplementation(({ children }) => <>{children}</>);
    render(<Root />);

    expect(screen.getByText('Worklist')).toBeInTheDocument();
    expect(mockUserHasAccess.mock.calls[0][0]).toMatchObject({ privilege: 'app:home.imagenes' });
  });

  it('shows no patient to anyone else', () => {
    mockUserHasAccess.mockImplementation(({ fallback }) => <>{fallback}</>);
    render(<Root />);

    expect(screen.queryByText('Worklist')).not.toBeInTheDocument();
  });
});
