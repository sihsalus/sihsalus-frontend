import { OverflowMenuItem } from '@carbon/react';
import { render, screen } from '@testing-library/react';
import { RowMenu } from './imaging-row-actions.component';

describe('RowMenu', () => {
  it('names its button after the row and keeps the tooltip short, so that it does not cover the row', () => {
    render(
      <RowMenu name="Knee X-ray, Synthetic Patient">
        <OverflowMenuItem itemText="Write report" />
      </RowMenu>,
    );

    expect(screen.getByRole('button', { name: 'More options: Knee X-ray, Synthetic Patient' })).toBeInTheDocument();
    expect(screen.getByRole('tooltip', { hidden: true })).toHaveTextContent(/^More options$/);
  });

  it('does not appear when the row has no options', () => {
    render(<RowMenu name="Knee X-ray">{false}</RowMenu>);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
