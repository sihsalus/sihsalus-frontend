import { showSnackbar } from '@openmrs/esm-framework';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeShift, startRosterServer } from '../../test-utils/roster-server';
import { type Shift } from '../roster';
import PublishRosterModal from './publish-roster.modal';

const renderModal = (shifts: Array<Shift>) => {
  const props = { close: vi.fn(), month: '2027-01', onPublished: vi.fn(), shifts };
  render(<PublishRosterModal {...props} />);
  return props;
};

const publish = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Publicar' }));

describe('PublishRosterModal', () => {
  const drafts = [
    makeShift('ana', '2027-01-04', { status: 'draft' }),
    makeShift('ana', '2027-01-05', { status: 'draft' }),
    makeShift('rosa', '2027-01-04', { status: 'draft' }),
  ];

  it('publishes the shifts of each person after a confirmation', async () => {
    const user = userEvent.setup();
    const { read, sent } = startRosterServer({ shifts: drafts });
    const { close, onPublished } = renderModal(drafts);

    expect(screen.getByRole('heading', { name: '¿Publicar el rol de January 2027?' })).toBeInTheDocument();
    expect(screen.getByText('Pasarán de borrador a publicados 3 turnos de 2 profesionales.')).toBeInTheDocument();
    expect(sent).toEqual([]);
    await publish(user);

    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(read('2027-01.ana').shifts.map(({ status }) => status)).toEqual(['published', 'published']);
    expect(read('2027-01.rosa').shifts.map(({ status }) => status)).toEqual(['published']);
    expect(onPublished).toHaveBeenCalledTimes(1);
    expect(showSnackbar).toHaveBeenCalledWith({ kind: 'success', subtitle: 'January 2027', title: 'Rol publicado' });
  });

  it('says whose shifts are missing, and only sends those ones again', async () => {
    const user = userEvent.setup();
    const { read, refused, sent } = startRosterServer({ shifts: drafts });
    const { close, onPublished } = renderModal(drafts);
    refused.add('2027-01.rosa');
    await publish(user);

    expect(await screen.findByText('Rosa Quispe Huanca')).toBeInTheDocument();
    expect(screen.getByText('No se pudo publicar el rol de')).toBeInTheDocument();
    expect(close).not.toHaveBeenCalled();
    // What was published is seen in the page.
    expect(onPublished).toHaveBeenCalledTimes(1);
    expect(sent).toEqual(['2027-01.ana']);

    refused.clear();
    await publish(user);
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(sent).toEqual(['2027-01.ana', '2027-01.rosa']);
    expect(read('2027-01.rosa').shifts[0].status).toBe('published');
  });
});
