const express = require('express');
const { body, validationResult } = require('express-validator');
const Employee = require('../../models/Employee');
const LeaveBalance = require('../../models/LeaveBalance');
const LeaveRequest = require('../../models/LeaveRequest');
const LeaveDay = require('../../models/LeaveDay');
const LeaveAudit = require('../../models/LeaveAudit');
const Attendance = require('../../models/Attendance');
const { pageLoginRequired, pageRole } = require('../../middleware/pageAuth');
const { checkCsrf, setFlash } = require('../../utils/pages');
const { kampalaDayKey, isDayKey } = require('../../utils/time');
const { workingDayKeys, allocationsFor, leaveTypes } = require('../../utils/leave');
const { annualAllowances, hrApprovalThreshold } = require('../../config/leave');
const attendancePolicy = require('../../config/attendance');

const router = express.Router();
router.use(pageLoginRequired);
router.use((req, res, next) => { res.locals.currentPath = req.path; next(); });

async function ensureBalances(employeeId, allocations) {
  const years = allocations.map((item) => item.year);
  const existing = await LeaveBalance.find({ employee: employeeId, year: { $in: years } });
  const present = new Set(existing.map((row) => `${row.year}:${row.type}`));
  const ops = [];
  years.forEach((year) => leaveTypes.forEach((type) => {
    if (!present.has(`${year}:${type}`)) ops.push({
      updateOne: {
        filter: { employee: employeeId, year, type },
        update: { $setOnInsert: { employee: employeeId, year, type, allocated: annualAllowances[type] } },
        upsert: true,
      },
    });
  }));
  if (ops.length) await LeaveBalance.bulkWrite(ops, { ordered: false });
  return LeaveBalance.find({ employee: employeeId, year: { $in: years } }).sort({ year: 1, type: 1 });
}

async function changeBalances(employeeId, type, allocations, from, to) {
  for (const allocation of allocations) {
    const inc = {};
    if (from) inc[from] = -allocation.days;
    if (to) inc[to] = (inc[to] || 0) + allocation.days;
    const balance = await LeaveBalance.findOneAndUpdate(
      { employee: employeeId, year: allocation.year, type, ...(from ? { [from]: { $gte: allocation.days } } : {}) },
      { $inc: inc }, { returnDocument: 'after', runValidators: true },
    );
    if (!balance) throw new Error('Leave balance changed before this action could be completed.');
  }
}

async function releaseRequest(request, source, destination = null) {
  await changeBalances(request.employee, request.type, request.yearAllocations, source, destination);
  await LeaveDay.deleteMany({ request: request._id });
}

function balancesForView(rows) {
  return rows.map((row) => ({
    ...row.toObject(),
    available: row.allocated === null ? null : Math.max(0, row.allocated - row.used - row.pending),
  }));
}

router.get('/leave', async (req, res) => {
  const employee = await Employee.findOne({ user: req.user._id });
  const year = Number(kampalaDayKey().slice(0, 4));
  const balances = employee ? await ensureBalances(employee._id, [{ year }]) : [];
  const requests = employee ? await LeaveRequest.find({ employee: employee._id }).sort({ createdAt: -1 }).limit(100) : [];
  res.render('leave/mine', {
    title: 'My leave', user: req.user, employee, year,
    balances: balancesForView(balances), requests, leaveTypes, annualAllowances, today: kampalaDayKey(),
    holidays: attendancePolicy.holidays, nonWorkingDays: attendancePolicy.daysOff, workingDays: attendancePolicy.workingDays,
  });
});

router.post('/leave/requests', checkCsrf,
  body('type').isIn(leaveTypes), body('startDate').custom(isDayKey), body('endDate').custom(isDayKey),
  body('reason').optional({ values: 'falsy' }).trim().isLength({ max: 1000 }), async (req, res) => {
    const employee = await Employee.findOne({ user: req.user._id });
    if (!employee) { setFlash(res, 'Your account is not linked to an employee record yet.'); return res.redirect('/leave'); }
    if (!validationResult(req).isEmpty() || req.body.startDate < kampalaDayKey() || req.body.startDate > req.body.endDate) {
      setFlash(res, 'Enter a valid leave type and a date range starting today or later.'); return res.redirect('/leave');
    }
    const dayKeys = workingDayKeys(req.body.startDate, req.body.endDate);
    if (!dayKeys.length) { setFlash(res, 'This date range contains zero working days. Choose working days outside weekends and public holidays.'); return res.redirect('/leave'); }
    if (await LeaveDay.exists({ employee: employee._id, dayKey: { $in: dayKeys } })) {
      setFlash(res, 'These dates overlap another pending or approved leave request.'); return res.redirect('/leave');
    }
    const allocations = allocationsFor(dayKeys);
    const manager = employee.manager;
    const balances = await ensureBalances(employee._id, allocations);
    for (const allocation of allocations) {
      const row = balances.find((item) => item.year === allocation.year && item.type === req.body.type);
      if (row && row.allocated !== null && row.allocated - row.used - row.pending < allocation.days) {
        setFlash(res, `Not enough ${req.body.type} leave is available for ${allocation.year}.`); return res.redirect('/leave');
      }
    }
    let request;
    const reserved = [];
    try {
      request = await LeaveRequest.create({
        employee: employee._id, type: req.body.type, startDate: req.body.startDate, endDate: req.body.endDate,
        workingDays: dayKeys.length, yearAllocations: allocations, reason: req.body.reason || '',
        status: 'pending_manager', managerApprover: manager || undefined,
      });
      await LeaveDay.insertMany(dayKeys.map((dayKey) => ({ employee: employee._id, request: request._id, dayKey })), { ordered: true });
      for (const allocation of allocations) {
        const capped = annualAllowances[req.body.type] !== null;
        const filter = { employee: employee._id, year: allocation.year, type: req.body.type };
        if (capped) filter.$expr = { $gte: [{ $subtract: ['$allocated', { $add: ['$used', '$pending'] }] }, allocation.days] };
        const balance = await LeaveBalance.findOneAndUpdate(filter, { $inc: { pending: allocation.days } }, { returnDocument: 'after', runValidators: true });
        if (!balance) throw new Error('Leave balance changed before this request could be reserved.');
        reserved.push(allocation);
      }
    } catch (error) {
      if (request) {
        await LeaveDay.deleteMany({ request: request._id });
        await LeaveRequest.deleteOne({ _id: request._id });
        for (const allocation of reserved) await LeaveBalance.updateOne({ employee: employee._id, year: allocation.year, type: req.body.type, pending: { $gte: allocation.days } }, { $inc: { pending: -allocation.days } });
      }
      setFlash(res, error.code === 11000 ? 'These dates overlap another pending or approved leave request.' : (error.message || 'Could not submit this leave request.'));
      return res.redirect('/leave');
    }
    setFlash(res, 'Leave request submitted. Your balance is reserved while it awaits approval.');
    return res.redirect('/leave');
  });

router.get('/leave/team', pageRole('line_manager'), async (req, res) => {
  const manager = await Employee.findOne({ user: req.user._id });
  const reports = manager ? await Employee.find({ manager: manager._id }).select('_id firstName lastName employeeNo department').sort('employeeNo') : [];
  const requests = reports.length ? await LeaveRequest.find({ employee: { $in: reports.map((item) => item._id) }, status: 'pending_manager' }).populate('employee', 'firstName lastName employeeNo department').sort({ createdAt: 1 }) : [];
  res.render('leave/team', { title: 'Team requests', user: req.user, requests, hrApprovalThreshold });
});

router.post('/leave/requests/:id/manager', pageRole('line_manager'), checkCsrf,
  body('decision').isIn(['approve', 'reject']), body('comment').optional({ values: 'falsy' }).trim().isLength({ max: 1000 }), async (req, res) => {
    const manager = await Employee.findOne({ user: req.user._id });
    const request = await LeaveRequest.findById(req.params.id);
    const ownRequest = request && String(request.employee) === String(manager && manager._id);
    if (!request || !manager || String(request.managerApprover) !== String(manager._id) || request.status !== 'pending_manager' || ownRequest) {
      setFlash(res, 'This request is not available for your approval.'); return res.redirect('/leave/team');
    }
    if (req.body.decision === 'reject' && !req.body.comment?.trim()) { setFlash(res, 'A comment is required when rejecting a request.'); return res.redirect('/leave/team'); }
    if (!validationResult(req).isEmpty()) { setFlash(res, 'Enter a valid approval comment.'); return res.redirect('/leave/team'); }
    const nextStatus = req.body.decision === 'reject' ? 'rejected' : (request.workingDays > hrApprovalThreshold ? 'pending_hr' : 'approved');
    if (nextStatus === 'approved') {
      const occupied = await Attendance.exists({ employee: request.employee, dayKey: { $in: (await LeaveDay.find({ request: request._id }).distinct('dayKey')) }, checkInAt: { $exists: true } });
      if (occupied) { setFlash(res, 'This request includes a date with recorded attendance and cannot be approved as leave.'); return res.redirect('/leave/team'); }
    }
    const updated = await LeaveRequest.findOneAndUpdate({ _id: request._id, status: 'pending_manager' }, {
      $set: { status: nextStatus, managerComment: req.body.comment || '', ...(req.body.decision === 'reject' ? { rejectionComment: req.body.comment, decidedAt: new Date() } : {}) },
    }, { returnDocument: 'after' });
    if (!updated) { setFlash(res, 'This request was already updated.'); return res.redirect('/leave/team'); }
    if (nextStatus === 'rejected') await releaseRequest(updated, 'pending');
    if (nextStatus === 'approved') {
      await changeBalances(updated.employee, updated.type, updated.yearAllocations, 'pending', 'used');
      const days = await LeaveDay.find({ request: updated._id });
      await Attendance.bulkWrite(days.map(({ employee, dayKey }) => ({ updateOne: { filter: { employee, dayKey }, update: { $setOnInsert: { employee, dayKey, status: 'on_leave' } }, upsert: true } })), { ordered: true });
    }
    await LeaveAudit.create({ request: updated._id, actor: req.user._id, action: req.body.decision === 'reject' ? 'rejected' : 'manager_approved', comment: req.body.comment || '', fromStatus: 'pending_manager', toStatus: nextStatus });
    setFlash(res, nextStatus === 'pending_hr' ? 'Manager approval recorded. HR review is still required.' : nextStatus === 'approved' ? 'Leave approved.' : 'Leave request rejected.');
    return res.redirect('/leave/team');
  });

router.get('/leave/overview', pageRole('admin', 'hr_manager'), async (req, res) => {
  const requests = await LeaveRequest.find({ $or: [{ status: 'pending_hr' }, { status: 'pending_manager', managerApprover: null }] })
    .populate('employee', 'firstName lastName employeeNo department manager').sort({ createdAt: 1 });
  const balances = await LeaveBalance.find().populate('employee', 'firstName lastName employeeNo').sort({ year: -1, type: 1 }).limit(500);
  res.render('leave/overview', { title: 'Leave overview', user: req.user, requests, balances: balancesForView(balances), hrApprovalThreshold });
});

router.post('/leave/requests/:id/hr', pageRole('admin', 'hr_manager'), checkCsrf,
  body('decision').isIn(['approve', 'reject']), body('comment').optional({ values: 'falsy' }).trim().isLength({ max: 1000 }), async (req, res) => {
    const request = await LeaveRequest.findById(req.params.id);
    const actorEmployee = await Employee.findOne({ user: req.user._id });
    if (!request || !['pending_hr', 'pending_manager'].includes(request.status) || (request.status === 'pending_manager' && request.managerApprover) || (actorEmployee && String(request.employee) === String(actorEmployee._id))) {
      setFlash(res, 'This request is not available for your approval.'); return res.redirect('/leave/overview');
    }
    if (req.body.decision === 'reject' && !req.body.comment?.trim()) { setFlash(res, 'A comment is required when rejecting a request.'); return res.redirect('/leave/overview'); }
    if (!validationResult(req).isEmpty()) { setFlash(res, 'Enter a valid approval comment.'); return res.redirect('/leave/overview'); }
    if (req.body.decision === 'approve') {
      const dayKeys = await LeaveDay.find({ request: request._id }).distinct('dayKey');
      const occupied = await Attendance.exists({ employee: request.employee, dayKey: { $in: dayKeys }, checkInAt: { $exists: true } });
      if (occupied) { setFlash(res, 'This request includes a date with recorded attendance and cannot be approved as leave.'); return res.redirect('/leave/overview'); }
    }
    const fromStatus = request.status;
    const toStatus = req.body.decision === 'reject' ? 'rejected' : 'approved';
    const updated = await LeaveRequest.findOneAndUpdate({ _id: request._id, status: fromStatus }, {
      $set: { status: toStatus, hrApprover: req.user._id, hrComment: req.body.comment || '', ...(toStatus === 'rejected' ? { rejectionComment: req.body.comment, decidedAt: new Date() } : { decidedAt: new Date() }) },
    }, { returnDocument: 'after' });
    if (!updated) { setFlash(res, 'This request was already updated.'); return res.redirect('/leave/overview'); }
    if (toStatus === 'rejected') await releaseRequest(updated, 'pending');
    else {
      await changeBalances(updated.employee, updated.type, updated.yearAllocations, 'pending', 'used');
      const days = await LeaveDay.find({ request: updated._id });
      await Attendance.bulkWrite(days.map(({ employee, dayKey }) => ({ updateOne: { filter: { employee, dayKey }, update: { $setOnInsert: { employee, dayKey, status: 'on_leave' } }, upsert: true } })), { ordered: true });
    }
    await LeaveAudit.create({ request: updated._id, actor: req.user._id, action: toStatus === 'approved' ? 'hr_approved' : 'rejected', comment: req.body.comment || '', fromStatus, toStatus });
    setFlash(res, toStatus === 'approved' ? 'Leave approved and added to attendance.' : 'Leave request rejected.');
    return res.redirect('/leave/overview');
  });

router.post('/leave/requests/:id/cancel', checkCsrf, async (req, res) => {
  const employee = await Employee.findOne({ user: req.user._id });
  const request = await LeaveRequest.findOne({ _id: req.params.id, employee: employee && employee._id });
  if (!request || !['pending_manager', 'pending_hr', 'approved'].includes(request.status) || request.startDate < kampalaDayKey()) {
    setFlash(res, 'Only your future pending or approved leave can be cancelled.'); return res.redirect('/leave');
  }
  const fromStatus = request.status;
  const updated = await LeaveRequest.findOneAndUpdate({ _id: request._id, status: fromStatus }, { $set: { status: 'cancelled', cancelledAt: new Date() } }, { returnDocument: 'after' });
  if (!updated) { setFlash(res, 'This request was already updated.'); return res.redirect('/leave'); }
  if (fromStatus === 'approved') {
    await changeBalances(updated.employee, updated.type, updated.yearAllocations, 'used', null);
    await Attendance.deleteMany({ employee: updated.employee, dayKey: { $gte: updated.startDate, $lte: updated.endDate }, status: 'on_leave' });
    await LeaveDay.deleteMany({ request: updated._id });
  } else await releaseRequest(updated, 'pending');
  await LeaveAudit.create({ request: updated._id, actor: req.user._id, action: 'cancelled', comment: '', fromStatus, toStatus: 'cancelled' });
  setFlash(res, 'Leave cancelled and balance restored.');
  return res.redirect('/leave');
});

module.exports = router;
