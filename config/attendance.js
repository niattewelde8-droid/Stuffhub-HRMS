// Adjust the default shift and calendar for company policy before rollout.
// Holiday and daysOff entries use Kampala calendar dates in YYYY-MM-DD format.
module.exports = {
  timeZone: 'Africa/Kampala',
  startTime: '09:00',
  graceMinutes: 10,
  workingDays: [1, 2, 3, 4, 5], // Monday through Friday; Sunday = 0.
  holidays: [],
  daysOff: [],
};
