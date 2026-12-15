const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
const timezone = require('dayjs/plugin/timezone');

dayjs.extend(utc);
dayjs.extend(timezone);

const timeZone = 'Africa/Kampala';

function kampalaDayKey(value = dayjs.utc()) {
  return dayjs(value).tz(timeZone).format('YYYY-MM-DD');
}

function isDayKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return dayjs.tz(`${value}T12:00:00`, timeZone).format('YYYY-MM-DD') === value;
}

function formatKampala(value, format = 'HH:mm') {
  return value ? dayjs(value).tz(timeZone).format(format) : '';
}

module.exports = { dayjs, timeZone, kampalaDayKey, isDayKey, formatKampala };
