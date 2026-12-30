import {
  checkedInAppointmentsPanelConfigSchema,
  expectedAppointmentsPanelConfigSchema,
} from './scheduled-appointments-config-schema';

describe('scheduled appointments panel config', () => {
  it('keeps still-scheduled appointments reachable when viewing past dates', () => {
    // Regression guard: with this flag off, appointments that stayed Scheduled on a past date
    // were unreachable in every tab, so staff could never resolve (e.g. mark as missed) them.
    expect(expectedAppointmentsPanelConfigSchema.showForPastDate._default).toBe(true);
  });

  it('shows checked-in appointments for review on past dates and keeps future dates hidden', () => {
    expect(checkedInAppointmentsPanelConfigSchema.showForPastDate._default).toBe(true);
    expect(checkedInAppointmentsPanelConfigSchema.showForToday._default).toBe(true);
    expect(checkedInAppointmentsPanelConfigSchema.showForFutureDate._default).toBe(false);
  });
});
