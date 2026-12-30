import { makeRoom, makeShift, startRosterServer } from '../test-utils/roster-server';
import {
  DamagedRosterError,
  OverlappingShiftError,
  publishShifts,
  removeRoom,
  removeShift,
  saveRoom,
  saveShifts,
} from './roster.resource';

const month = '2027-01';

describe('what is saved of a roster', () => {
  it('keeps what somebody else saved since the page was read', async () => {
    const { read, sent } = startRosterServer({
      shifts: [makeShift('ana', '2027-01-04'), makeShift('ana', '2027-02-01'), makeShift('luis', '2027-01-04')],
    });
    await saveShifts(month, 'ana', [makeShift('ana', '2027-01-05')]);

    expect(read('2027-01.ana').shifts.map(({ date }) => date)).toEqual(['2027-01-04', '2027-01-05']);
    // The other months and the other people have settings of their own.
    expect(sent).toEqual(['2027-01.ana']);
  });

  it('refuses a second shift at the same time', async () => {
    const { sent } = startRosterServer({ shifts: [makeShift('ana', '2027-01-04')] });
    const other = makeShift('ana', '2027-01-04', { startTime: '12:00' });

    await expect(saveShifts(month, 'ana', [other])).rejects.toThrow(OverlappingShiftError);
    expect(sent).toEqual([]);
  });

  it('puts a changed shift in the place of the one that it was', async () => {
    const saved = makeShift('ana', '2027-01-04');
    const { read } = startRosterServer({ shifts: [saved] });
    await saveShifts(month, 'ana', [makeShift('ana', '2027-01-04', { endTime: '12:00' })], saved.id);

    expect(read('2027-01.ana').shifts).toMatchObject([{ date: '2027-01-04', endTime: '12:00' }]);
  });

  it('takes the shifts of a person and month from where everything was together', async () => {
    const former = {
      resourceAvailabilities: [makeRoom()],
      shifts: [makeShift('ana', '2027-01-04'), makeShift('ana', '2027-02-01'), makeShift('luis', '2027-01-04')],
    };
    const { read, sent } = startRosterServer({ former });
    await removeShift(month, former.shifts[0]);
    await saveRoom(makeRoom({ id: 'other' }));

    expect(read('2027-01.ana').shifts).toEqual([]);
    expect(read('rooms').resourceAvailabilities.map(({ id }) => id)).toEqual(['office-hours', 'other']);
    // Nothing is lost if it was a mistake.
    expect(read('roster')).toEqual(former);
    expect(sent).toEqual(['2027-01.ana', 'rooms']);
  });

  it('does not bring back what was already removed', async () => {
    const saved = makeShift('ana', '2027-01-04');
    const { read } = startRosterServer({ former: { shifts: [saved] } });
    await removeShift(month, saved);
    await saveShifts(month, 'ana', [makeShift('ana', '2027-01-06')]);

    expect(read('2027-01.ana').shifts.map(({ date }) => date)).toEqual(['2027-01-06']);
  });

  it('publishes only the drafts that were asked for', async () => {
    const drafts = ['2027-01-04', '2027-01-05'].map((date) => makeShift('ana', date, { status: 'draft' }));
    const suspended = makeShift('ana', '2027-01-06', { status: 'suspended' });
    const { read } = startRosterServer({ shifts: [...drafts, suspended] });
    await publishShifts(month, 'ana', [drafts[0].id, suspended.id]);

    expect(read('2027-01.ana').shifts.map(({ status }) => status)).toEqual(['published', 'draft', 'suspended']);
  });

  it.each(['{"shifts": [', 'null', '{"shifts": {}}'])('never writes over what it cannot read: %s', async (value) => {
    const { sent, write } = startRosterServer();
    write('sihsalus.staffScheduling.2027-01.ana', value);
    write('sihsalus.staffScheduling.rooms', value);

    await expect(saveShifts(month, 'ana', [makeShift('ana', '2027-01-04')])).rejects.toThrow(DamagedRosterError);
    await expect(removeRoom('office-hours')).rejects.toThrow(DamagedRosterError);
    expect(sent).toEqual([]);
  });
});
