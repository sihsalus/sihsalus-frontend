import { render, screen } from '@testing-library/react';
import { useAnemiaScreening } from '../../../hooks/useAnemiaScreening';
import AnemiaScreening from './anemia-screening.component';

vi.mock('../../../hooks/useAnemiaScreening', () => ({ useAnemiaScreening: vi.fn() }));
vi.mock('../../../hooks/useCREDFormLauncher', () => ({
  useCREDFormLauncher: vi.fn(() => ({ launchForm: vi.fn(), isLoading: false })),
}));

it.each([
  ['no anemia, whose concept is called "Ninguno"', { display: 'Ninguno', needsAttention: false }, 'Sin anemia'],
  ['the degree of the anemia', { display: 'Leve', needsAttention: true }, 'Leve'],
])('shows %s', (_name, classification, text) => {
  vi.mocked(useAnemiaScreening).mockReturnValue({
    lastHb: 11.5,
    classification,
    lastDate: '23/12/2026',
    nextDueDate: '23/03/2027',
    isLoading: false,
    error: null,
    mutate: vi.fn(),
  });

  render(<AnemiaScreening patientUuid="synthetic-child" />);

  expect(screen.getByText(text)).toBeInTheDocument();
  expect(screen.queryByText('Ninguno')).not.toBeInTheDocument();
});
