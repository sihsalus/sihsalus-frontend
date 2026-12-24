import { ComponentContext, useLayoutType } from '@openmrs/esm-react-utils';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ActionMenuButton2 } from './action-menu-button2.component';

vi.mock('@openmrs/esm-react-utils', async () => ({
  ...(await vi.importActual('@openmrs/esm-react-utils')),
  useLayoutType: vi.fn(),
}));

vi.mock('../workspace2', () => ({
  launchWorkspace2: vi.fn(),
  useWorkspace2Store: () => ({
    hideWindow: vi.fn(),
    isMostRecentlyOpenedWindowHidden: false,
    openedWindows: [],
    restoreWindow: vi.fn(),
  }),
}));

const renderButton = (layout: ReturnType<typeof useLayoutType>) => {
  vi.mocked(useLayoutType).mockReturnValue(layout);
  render(
    <ComponentContext.Provider value={{ featureName: 'order-basket-action', moduleName: '@openmrs/test' }}>
      <ActionMenuButton2
        icon={(props) => <svg {...props} />}
        label="Order basket"
        shortLabel="Basket"
        workspaceToLaunch={{ workspaceName: 'order-basket' }}
      />
    </ComponentContext.Provider>,
  );
};

describe('ActionMenuButton2', () => {
  it('shows one word on a phone and still announces the whole label', () => {
    renderButton('phone');

    expect(screen.getByText('Basket')).toBeInTheDocument();
    expect(screen.getByRole('button')).toHaveAccessibleName('Order basket');
  });

  it('shows the whole label on a tablet', () => {
    renderButton('tablet');

    expect(screen.queryByText('Basket')).not.toBeInTheDocument();
    expect(screen.getByText('Order basket')).toBeInTheDocument();
  });
});
