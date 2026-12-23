import { getOrderPriority, splitOrderPriority, withOrderPriority } from './order-priority';

const urgent = 'b96959db-2106-4ce7-b39b-6fcb2ca88cda';
const emergency = 'e724bdb6-2c75-4b6f-a00c-d43f2c372974';

describe('order priority mark', () => {
  it('keeps the priority without showing the mark', () => {
    const saved = withOrderPriority('En ayunas', urgent);

    expect(splitOrderPriority(saved)).toEqual({ instructions: 'En ayunas', priorityUuid: urgent });
  });

  it('replaces the previous priority instead of adding another one', () => {
    const saved = withOrderPriority(withOrderPriority('En ayunas', urgent), emergency);

    expect(splitOrderPriority(saved)).toEqual({ instructions: 'En ayunas', priorityUuid: emergency });
  });

  it.each([undefined, null, ''])('works without instructions (%s)', (instructions) => {
    expect(splitOrderPriority(withOrderPriority(instructions, urgent))).toEqual({
      instructions: '',
      priorityUuid: urgent,
    });
  });

  it.each(['ROUTINE', 'STAT', '', undefined])(
    'leaves the instructions untouched for the core urgency %s',
    (urgency) => {
      expect(withOrderPriority('Motivo:\n dolor ', urgency)).toBe('Motivo:\n dolor ');
    },
  );

  it('reads instructions that never had a mark', () => {
    expect(splitOrderPriority('Traer placas anteriores')).toEqual({ instructions: 'Traer placas anteriores' });
    expect(splitOrderPriority(null)).toEqual({ instructions: '' });
  });
});

describe('getOrderPriority', () => {
  it('prefers the priority that the professional chose', () => {
    expect(getOrderPriority({ instructions: withOrderPriority('En ayunas', emergency), urgency: 'STAT' })).toBe(
      'emergency',
    );
    expect(getOrderPriority({ instructions: withOrderPriority('', urgent.toUpperCase()), urgency: 'STAT' })).toBe(
      'urgent',
    );
  });

  it.each([
    ['STAT', 'urgent'],
    ['ROUTINE', 'routine'],
    ['ON_SCHEDULED_DATE', 'scheduled'],
    [undefined, 'routine'],
  ])('uses the urgency of OpenMRS without the mark (%s)', (urgency, priority) => {
    expect(getOrderPriority({ instructions: 'En ayunas', urgency })).toBe(priority);
  });
});
