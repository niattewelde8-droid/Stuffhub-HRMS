const policy = require('../config/attendance');
const { dayjs, timeZone, isDayKey, kampalaDayKey } = require('./time');

function isWorkingDay(dayKey) {
  if (!isDayKey(dayKey) || policy.holidays.includes(dayKey) || policy.daysOff.includes(dayKey)) return false;
  const localNoon = dayjs.tz(`${dayKey}T12:00:00`, timeZone);
  return policy.workingDays.includes(localNoon.day());
}

function attendanceForCheckIn(now = dayjs.utc()) {
  const checkInAt = dayjs(now).utc();
  const dayKey = kampalaDayKey(checkInAt);
  const startAt = dayjs.tz(`${dayKey}T${policy.startTime}:00`, timeZone);
  const graceEndsAt = startAt.add(policy.graceMinutes, 'minute');
  const isLate = checkInAt.valueOf() > graceEndsAt.valueOf();
  const minutesLate = isLate ? Math.ceil((checkInAt.valueOf() - graceEndsAt.valueOf()) / 60000) : 0;
  return { dayKey, checkInAt: checkInAt.toDate(), isLate, minutesLate };
}

module.exports = { policy, isWorkingDay, attendanceForCheckIn };
