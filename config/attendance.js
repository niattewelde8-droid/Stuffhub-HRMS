// Adjust the default shift and calendar for company policy before rollout.
// Holiday and daysOff entries use Kampala calendar dates in YYYY-MM-DD format.
module.exports = {
  timeZone: 'Africa/Kampala',
  startTime: '09:00',
  graceMinutes: 10,
  workingDays: [1, 2, 3, 4, 5], // Monday through Friday; Sunday = 0.
  holidays: [
    // 2026 fixed and specifically declared Uganda public holidays.
    '2026-01-01', // New Year's Day.
    '2026-01-15', // General election public holiday.
    '2026-01-16', // General election public holiday.
    '2026-01-26', // NRM Liberation Day.
    '2026-02-16', // Archbishop Janani Luwum Day.
    '2026-03-08', // International Women's Day.
    '2026-03-20', // Eid al-Fitr; Islamic lunar date, verify against the official government calendar.
    '2026-04-03', // Good Friday; movable date, verify against the official government calendar.
    '2026-04-06', // Easter Monday; movable date, verify against the official government calendar.
    '2026-05-01', // Labour Day.
    '2026-05-12', // Presidential inauguration public holiday (Legal Notice No. 9 of 2026).
    '2026-05-27', // Eid al-Adha; Islamic lunar date, verify against the official government calendar.
    '2026-06-03', // Uganda Martyrs' Day.
    '2026-06-09', // National Heroes' Day.
    '2026-10-09', // Independence Day.
    '2026-12-25', // Christmas Day.
    '2026-12-26', // Boxing Day.

    // 2027 recurring public holidays. Dates are Kampala calendar dates.
    '2027-01-01', // New Year's Day.
    '2027-01-26', // NRM Liberation Day.
    '2027-02-16', // Archbishop Janani Luwum Day.
    '2027-03-08', // International Women's Day.
    '2027-03-10', // Estimated Eid al-Fitr date; verify against the official government calendar after moon sighting.
    '2027-03-26', // Good Friday; movable date, verify against the official government calendar.
    '2027-03-29', // Easter Monday; movable date, verify against the official government calendar.
    '2027-05-01', // Labour Day.
    '2027-05-17', // Estimated Eid al-Adha date; verify against the official government calendar after moon sighting.
    '2027-06-03', // Uganda Martyrs' Day.
    '2027-06-09', // National Heroes' Day.
    '2027-10-09', // Independence Day.
    '2027-12-25', // Christmas Day.
    '2027-12-26', // Boxing Day.
  ],
  daysOff: [],
};
