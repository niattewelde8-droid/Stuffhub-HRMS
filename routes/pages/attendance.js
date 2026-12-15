const express = require('express');
const Attendance = require('../../models/Attendance');
const LeaveDay = require('../../models/LeaveDay');
const LeaveRequest = require('../../models/LeaveRequest');
const Employee = require('../../models/Employee');
const { pageLoginRequired, pageRole } = require('../../middleware/pageAuth');
const { checkCsrf, setFlash } = require('../../utils/pages');
const { dayjs, formatKampala, isDayKey, kampalaDayKey } = require('../../utils/time');
const { isWorkingDay, attendanceForCheckIn } = require('../../utils/attendance');

const router = express.Router();
router.use(pageLoginRequired);
const backToAttendance = (res) => res.redirect('/attendance');
const checkedInMessage = (record) => `Already checked in at ${formatKampala(record.checkInAt)}`;

router.get('/attendance', async (req, res) => {
  const employee = await Employee.findOne({ user: req.user._id });
  const dayKey = kampalaDayKey();
  const [today, history] = employee ? await Promise.all([
    Attendance.findOne({ employee: employee._id, dayKey }),
    Attendance.find({ employee: employee._id }).sort({ dayKey: -1 }).limit(30),
  ]) : [null, []];
  res.render('attendance/mine', {
    title: 'My attendance', user: req.user, employee, today, history, dayKey,
    isWorkingDay: isWorkingDay(dayKey), onLeaveToday: Boolean(today && today.status === 'on_leave'), formatKampala,
  });
});

router.post('/attendance/check-in', checkCsrf, async (req, res) => {
  const employee = await Employee.findOne({ user: req.user._id });
  if (!employee) { setFlash(res, 'Your account is not linked to an employee record yet.'); return backToAttendance(res); }
  const details = attendanceForCheckIn();
  if (!isWorkingDay(details.dayKey)) { setFlash(res, 'Check-in is not available on weekends, public holidays, or scheduled days off.'); return backToAttendance(res); }
  const reservedLeave = await LeaveDay.findOne({ employee: employee._id, dayKey: details.dayKey });
  if (reservedLeave && await LeaveRequest.exists({ _id: reservedLeave.request, status: 'approved' })) { setFlash(res, 'You have approved leave recorded for today.'); return backToAttendance(res); }
  const existing = await Attendance.findOne({ employee: employee._id, dayKey: details.dayKey });
  if (existing) { setFlash(res, checkedInMessage(existing)); return backToAttendance(res); }
  try {
    await Attendance.create({ employee: employee._id, ...details });
    setFlash(res, details.isLate ? `Check-in recorded at ${formatKampala(details.checkInAt)}. You are marked late.` : `Check-in recorded at ${formatKampala(details.checkInAt)}.`);
  } catch (err) {
    // A concurrent check-in can win between the lookup and the unique-index insert.
    if (err.code === 11000) {
      const existingRecord = await Attendance.findOne({ employee: employee._id, dayKey: details.dayKey });
      if (existingRecord) setFlash(res, checkedInMessage(existingRecord));
      else setFlash(res, 'Could not record check-in. Please try again.');
    } else {
      throw err;
    }
  }
  return backToAttendance(res);
});

router.post('/attendance/check-out', checkCsrf, async (req, res) => {
  const employee = await Employee.findOne({ user: req.user._id });
  if (!employee) { setFlash(res, 'Your account is not linked to an employee record yet.'); return backToAttendance(res); }
  const dayKey = kampalaDayKey();
  const record = await Attendance.findOne({ employee: employee._id, dayKey });
  if (!record) { setFlash(res, 'Check in before checking out.'); return backToAttendance(res); }
  if (record.checkOutAt) { setFlash(res, `Already checked out at ${formatKampala(record.checkOutAt)}.`); return backToAttendance(res); }
  const checkOutAt = dayjs.utc().toDate();
  await Attendance.findOneAndUpdate(
    { _id: record._id, checkOutAt: { $exists: false } },
    { checkOutAt },
    { returnDocument: 'after', runValidators: true },
  );
  setFlash(res, `Check-out recorded at ${formatKampala(checkOutAt)}.`);
  return backToAttendance(res);
});

router.get('/attendance/team', pageRole('line_manager'), async (req, res) => {
  const manager = await Employee.findOne({ user: req.user._id });
  const today = kampalaDayKey();
  const requestedDay = req.query.date;
  const dayKey = requestedDay && isDayKey(requestedDay) ? requestedDay : today;
  if (requestedDay && !isDayKey(requestedDay)) setFlash(res, 'Choose a valid attendance date.');
  const reports = manager ? await Employee.find({ manager: manager._id }).sort('employeeNo') : [];
  const employeeIds = reports.map((report) => report._id);
  const records = employeeIds.length
    ? await Attendance.find({ employee: { $in: employeeIds }, dayKey })
    : [];
  const byEmployee = new Map(records.map((record) => [String(record.employee), record]));
  res.render('attendance/team', { title: 'Team attendance', user: req.user, reports, byEmployee, dayKey, formatKampala });
});

router.get('/attendance/report', pageRole('admin', 'hr_manager'), async (req, res) => {
  const today = kampalaDayKey();
  const start = req.query.start || today;
  const end = req.query.end || today;
  if (!isDayKey(start) || !isDayKey(end) || start > end) {
    setFlash(res, 'Choose a valid date range.');
    return res.redirect('/attendance/report');
  }
  const records = await Attendance.find({ dayKey: { $gte: start, $lte: end } })
    .sort({ dayKey: -1, checkInAt: -1 })
    .populate('employee', 'employeeNo firstName lastName department');
  const summary = {
    records: records.length,
    late: records.filter((record) => record.isLate).length,
    checkedOut: records.filter((record) => Boolean(record.checkOutAt)).length,
  };
  res.render('attendance/report', { title: 'Attendance report', user: req.user, records, summary, start, end, formatKampala });
});

module.exports = router;
