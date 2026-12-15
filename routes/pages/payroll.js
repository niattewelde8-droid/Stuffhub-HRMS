const express = require('express');
const { body, validationResult } = require('express-validator');
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
const timezone = require('dayjs/plugin/timezone');
dayjs.extend(utc); dayjs.extend(timezone);
const PayrollRun = require('../../models/PayrollRun');
const Payslip = require('../../models/Payslip');
const PayrollAdjustment = require('../../models/PayrollAdjustment');
const Salary = require('../../models/Salary');
const Employee = require('../../models/Employee');
const Attendance = require('../../models/Attendance');
const LeaveRequest = require('../../models/LeaveRequest');
const LeaveDay = require('../../models/LeaveDay');
const AuditLog = require('../../models/AuditLog');
const { pageLoginRequired, pageRole } = require('../../middleware/pageAuth');
const { checkCsrf, setFlash } = require('../../utils/pages');
const { isWorkingDay } = require('../../utils/attendance');
const { kampalaDayKey } = require('../../utils/time');
const { calculatePayroll } = require('../../utils/payroll');

const router = express.Router();
router.use(pageLoginRequired);
const payrollRoles = pageRole('payroll_officer', 'hr_manager');
const formatUGX = value => `UGX ${Math.round(Number(value) || 0).toLocaleString('en-UG')}`;

async function attendanceCounts(employeeId, year, month, endDate, hiredAt) {
  const monthStart = `${year}-${String(month).padStart(2, '0')}-01`;
  const monthEnd = dayjs.tz(`${monthStart}T12:00:00`, 'Africa/Kampala').endOf('month').format('YYYY-MM-DD');
  const through = [monthEnd, endDate].sort()[0];
  const effectiveStart = hiredAt ? [monthStart, dayjs(hiredAt).tz('Africa/Kampala').format('YYYY-MM-DD')].sort().at(-1) : monthStart;
  let workingDays = 0;
  for (let cursor = dayjs.tz(`${effectiveStart}T12:00:00`, 'Africa/Kampala'); cursor.format('YYYY-MM-DD') <= monthEnd; cursor = cursor.add(1, 'day')) {
    if (isWorkingDay(cursor.format('YYYY-MM-DD'))) workingDays += 1;
  }
  const unpaid = await LeaveRequest.find({ employee: employeeId, type: 'unpaid', status: 'approved', startDate: { $lte: monthEnd }, endDate: { $gte: effectiveStart } }).select('_id');
  const unpaidKeys = unpaid.length ? await LeaveDay.find({ employee: employeeId, request: { $in: unpaid.map(item => item._id) }, dayKey: { $gte: effectiveStart, $lte: through } }).distinct('dayKey') : [];
  const present = await Attendance.find({ employee: employeeId, dayKey: { $gte: effectiveStart, $lte: through } }).distinct('dayKey');
  const leaveKeys = await LeaveDay.find({ employee: employeeId, dayKey: { $gte: effectiveStart, $lte: through } }).distinct('dayKey');
  const presentSet = new Set([...present, ...leaveKeys]);
  let absenceDays = 0;
  for (let cursor = dayjs.tz(`${effectiveStart}T12:00:00`, 'Africa/Kampala'); cursor.format('YYYY-MM-DD') <= through; cursor = cursor.add(1, 'day')) {
    const key = cursor.format('YYYY-MM-DD');
    if (isWorkingDay(key) && !presentSet.has(key)) absenceDays += 1;
  }
  return { workingDays, unpaidLeaveDays: unpaidKeys.length, absenceDays };
}

router.get('/payroll', payrollRoles, async (req, res) => {
  const runs = await PayrollRun.find().populate('preparedBy', 'name').populate('approvedBy', 'name').sort({ year: -1, month: -1 });
  res.render('payroll/runs', { title: 'Payroll runs', user: req.user, runs });
});
router.post('/payroll/runs', pageRole('payroll_officer'), checkCsrf,
  body('year').isInt({ min: 2020, max: 2100 }), body('month').isInt({ min: 1, max: 12 }), async (req, res) => {
    if (!validationResult(req).isEmpty()) { setFlash(res, 'Choose a valid year and month.'); return res.redirect('/payroll'); }
    const year = Number(req.body.year); const month = Number(req.body.month);
    let run;
    try { run = await PayrollRun.create({ year, month, preparedBy: req.user._id, status: 'draft' }); }
    catch (error) { if (error.code === 11000) { setFlash(res, 'A payroll run already exists for this month.'); return res.redirect('/payroll'); } throw error; }
    const employees = await Employee.find({ status: { $in: ['active', 'onboarding', 'offboarding'] } }).sort('employeeNo');
    const monthEnd = dayjs.tz(`${year}-${String(month).padStart(2, '0')}-01T12:00:00`, 'Africa/Kampala').endOf('month').format('YYYY-MM-DD');
    const adjustmentsToApply = [];
    for (const employee of employees) {
      const salary = await Salary.findOne({ employee: employee._id });
      if (!salary) continue;
      const attendance = await attendanceCounts(employee._id, year, month, kampalaDayKey(), employee.startDate);
      const adjustments = await PayrollAdjustment.find({ employee: employee._id, appliedRun: { $exists: false } });
      const calculation = calculatePayroll({ basic: salary.baseSalaryUGX, allowances: salary.allowances || [], ...attendance, otherDeductions: adjustments.reduce((sum, item) => sum + item.amount, 0) });
      await Payslip.updateOne({ run: run._id, employee: employee._id }, { $setOnInsert: { run: run._id, employee: employee._id, year, month, ...calculation } }, { upsert: true });
      adjustmentsToApply.push(...adjustments);
    }
    if (adjustmentsToApply.length) await PayrollAdjustment.updateMany({ _id: { $in: adjustmentsToApply.map(item => item._id) }, appliedRun: { $exists: false } }, { $set: { appliedRun: run._id } });
    await AuditLog.create({ actor: req.user._id, action: 'payroll_prepared', entityType: 'PayrollRun', entityId: String(run._id), metadata: { year, month, employeeCount: employees.length } });
    setFlash(res, 'Payroll draft prepared. Review the snapshots before submitting.'); return res.redirect(`/payroll/runs/${run._id}`);
  });

router.get('/payroll/runs/:id', payrollRoles, async (req, res) => {
  const run = await PayrollRun.findById(req.params.id).populate('preparedBy', 'name').populate('approvedBy', 'name');
  if (!run) return res.status(404).render('error', { title: 'Run not found', message: 'Payroll run not found.', user: req.user });
  const payslips = await Payslip.find({ run: run._id }).populate('employee', 'employeeNo firstName lastName department').sort('employee');
  res.render('payroll/run', { title: `Payroll ${run.year}-${String(run.month).padStart(2, '0')}`, user: req.user, run, payslips, formatUGX });
});
router.post('/payroll/runs/:id/submit', pageRole('payroll_officer'), checkCsrf, async (req, res) => {
  const run = await PayrollRun.findOneAndUpdate({ _id: req.params.id, status: 'draft', preparedBy: req.user._id }, { $set: { status: 'submitted' } }, { returnDocument: 'after' });
  setFlash(res, run ? 'Payroll submitted for HR approval.' : 'Only your draft runs can be submitted.'); return res.redirect(`/payroll/runs/${req.params.id}`);
});
router.post('/payroll/runs/:id/approve', pageRole('hr_manager'), checkCsrf,
  body('decision').isIn(['approve', 'reject']), body('reason').optional({ values: 'falsy' }).trim().isLength({ max: 1000 }), async (req, res) => {
    if (!validationResult(req).isEmpty() || (req.body.decision === 'reject' && !req.body.reason?.trim())) { setFlash(res, 'A written reason is required to reject payroll.'); return res.redirect(`/payroll/runs/${req.params.id}`); }
    const run = await PayrollRun.findById(req.params.id);
    if (!run || run.status !== 'submitted' || String(run.preparedBy) === String(req.user._id)) { setFlash(res, 'This run cannot be approved by this account.'); return res.redirect(`/payroll/runs/${req.params.id}`); }
    run.status = req.body.decision === 'approve' ? 'approved' : 'draft'; run.approvedBy = req.body.decision === 'approve' ? req.user._id : undefined; await run.save();
    await AuditLog.create({ actor: req.user._id, action: req.body.decision === 'approve' ? 'payroll_approved' : 'payroll_rejected', entityType: 'PayrollRun', entityId: String(run._id), reason: req.body.reason || '' });
    setFlash(res, req.body.decision === 'approve' ? 'Payroll approved.' : 'Payroll returned to draft with the correction reason recorded.'); return res.redirect(`/payroll/runs/${run._id}`);
  });
router.post('/payroll/runs/:id/lock', pageRole('payroll_officer'), checkCsrf, async (req, res) => {
  const run = await PayrollRun.findOneAndUpdate({ _id: req.params.id, status: 'approved' }, { $set: { status: 'locked', lockedAt: new Date() } }, { returnDocument: 'after' });
  if (!run) { setFlash(res, 'Only an approved run can be locked.'); return res.redirect(`/payroll/runs/${req.params.id}`); }
  await AuditLog.create({ actor: req.user._id, action: 'payroll_locked', entityType: 'PayrollRun', entityId: String(run._id) });
  setFlash(res, 'Payroll locked. Payslips are now available to employees.'); return res.redirect(`/payroll/runs/${run._id}`);
});

router.get('/payroll/adjustments/new', payrollRoles, async (req, res) => {
  const employees = await Employee.find({ status: { $ne: 'exited' } }).sort('employeeNo').select('employeeNo firstName lastName');
  res.render('payroll/adjustment', { title: 'Payroll adjustment', user: req.user, employees });
});
router.post('/payroll/adjustments', payrollRoles, checkCsrf,
  body('employee').isMongoId(), body('reason').trim().isLength({ min: 3, max: 1000 }), body('amount').isInt(), async (req, res) => {
    if (!validationResult(req).isEmpty()) { setFlash(res, 'Choose an employee, enter a whole-number adjustment, and provide a reason.'); return res.redirect('/payroll/adjustments/new'); }
    const employee = await Employee.findOne({ _id: req.body.employee, status: { $ne: 'exited' } });
    if (!employee) { setFlash(res, 'Choose an active employee record.'); return res.redirect('/payroll/adjustments/new'); }
    await PayrollAdjustment.create({ employee: employee._id, reason: req.body.reason, amount: Number(req.body.amount) });
    setFlash(res, 'Adjustment saved for a later payroll run.'); return res.redirect('/payroll');
  });

router.get('/my-payslips', pageRole('employee'), async (req, res) => {
  const employee = await Employee.findOne({ user: req.user._id });
  const slips = employee ? await Payslip.find({ employee: employee._id }).populate({ path: 'run', match: { status: 'locked' } }).sort({ year: -1, month: -1 }) : [];
  res.render('payroll/mine', { title: 'My payslips', user: req.user, slips: slips.filter(item => item.run) });
});
router.get('/my-payslips/:id', pageRole('employee'), async (req, res) => {
  const employee = await Employee.findOne({ user: req.user._id });
  const slip = employee ? await Payslip.findOne({ _id: req.params.id, employee: employee._id }).populate({ path: 'run', match: { status: 'locked' } }).populate('employee', 'employeeNo firstName lastName department') : null;
  if (!slip || !slip.run) return res.status(404).render('error', { title: 'Payslip unavailable', message: 'This payslip is not available.', user: req.user });
  res.render('payroll/slip', { title: 'Payslip', user: req.user, slip, formatUGX });
});
router.get('/payroll/payslips/:id', pageRole('payroll_officer', 'hr_manager'), async (req, res) => {
  const slip = await Payslip.findById(req.params.id).populate('run').populate('employee', 'employeeNo firstName lastName department');
  if (!slip || !slip.run || slip.run.status !== 'locked') return res.status(404).render('error', { title: 'Payslip unavailable', message: 'This payslip is not available.', user: req.user });
  res.render('payroll/slip', { title: 'Payslip', user: req.user, slip, formatUGX });
});
module.exports = router;
