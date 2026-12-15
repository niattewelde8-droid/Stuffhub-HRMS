const { dayjs, timeZone, isDayKey } = require('./time');
const { isWorkingDay } = require('./attendance');
const policy = require('../config/leave');

const leaveTypes = Object.keys(policy.annualAllowances);

function workingDayKeys(startDate, endDate) {
  if (!isDayKey(startDate) || !isDayKey(endDate) || startDate > endDate) return [];
  const days = [];
  let cursor = dayjs.tz(`${startDate}T12:00:00`, timeZone);
  const end = dayjs.tz(`${endDate}T12:00:00`, timeZone);
  while (cursor.isBefore(end) || cursor.isSame(end, 'day')) {
    const key = cursor.format('YYYY-MM-DD');
    if (isWorkingDay(key)) days.push(key);
    cursor = cursor.add(1, 'day');
  }
  return days;
}

function allocationsFor(dayKeys) {
  const counts = new Map();
  dayKeys.forEach((key) => {
    const year = Number(key.slice(0, 4));
    counts.set(year, (counts.get(year) || 0) + 1);
  });
  return [...counts].map(([year, days]) => ({ year, days }));
}

module.exports = { leaveTypes, workingDayKeys, allocationsFor };
