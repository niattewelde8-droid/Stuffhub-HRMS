const express = require('express');
const { body, validationResult } = require('express-validator');
const ExitCase = require('../../models/ExitCase');
const Employee = require('../../models/Employee');
const AssetAssignment = require('../../models/AssetAssignment');
const AuditLog = require('../../models/AuditLog');
const { pageLoginRequired, pageRole } = require('../../middleware/pageAuth');
const { checkCsrf, setFlash } = require('../../utils/pages');
const { isDayKey, kampalaDayKey } = require('../../utils/time');

const router = express.Router(); router.use(pageLoginRequired);
const exitOwners = ['asset_officer', 'line_manager', 'payroll_officer', 'hr_manager'];
const defaults = () => [
  { key: 'assets', label: 'Assets returned', ownerRole: 'asset_officer' },
  { key: 'handover', label: 'Work handover completed', ownerRole: 'line_manager' },
  { key: 'loans', label: 'Loans or advances settled', ownerRole: 'payroll_officer' },
  { key: 'final_pay', label: 'Final pay calculated', ownerRole: 'payroll_officer' },
  { key: 'access', label: 'Access and records closed', ownerRole: 'hr_manager' },
];

router.get('/offboarding', pageRole('admin', 'hr_manager', ...exitOwners, 'employee'), async (req, res) => {
  let filter = {};
  if (req.user.role === 'employee') {
    const employee = await Employee.findOne({ user: req.user._id }); filter = { employee: employee?._id || null };
  } else if (req.user.role === 'line_manager') {
    const manager = await Employee.findOne({ user: req.user._id });
    const reports = manager ? await Employee.find({ manager: manager._id }).select('_id') : [];
    filter = { employee: { $in: reports.map(item => item._id) }, 'clearanceItems.ownerRole': 'line_manager', status: { $nin: ['closed', 'requested'] } };
  } else if (!['admin', 'hr_manager'].includes(req.user.role)) filter = { 'clearanceItems.ownerRole': req.user.role, status: { $nin: ['closed', 'requested'] } };
  const cases = await ExitCase.find(filter).populate('employee', 'employeeNo firstName lastName department status').sort({ createdAt: -1 });
  const employees = ['hr_manager', 'admin'].includes(req.user.role) ? await Employee.find({ status: { $in: ['active', 'onboarding', 'offboarding'] } }).select('employeeNo firstName lastName department').sort('employeeNo') : [];
  res.render('offboarding/index', { title: 'Offboarding', user: req.user, cases, employees, isEmployee: req.user.role === 'employee' });
});
router.post('/offboarding', pageRole('admin', 'hr_manager'), checkCsrf,
  body('employee').isMongoId(), body('type').isIn(['resignation', 'termination', 'end_of_contract']), body('reason').trim().isLength({ min: 3, max: 2000 }), body('noticeDate').custom(isDayKey), body('lastWorkingDay').custom(isDayKey), async (req, res) => {
    if (!validationResult(req).isEmpty() || req.body.lastWorkingDay < req.body.noticeDate) { setFlash(res, 'Enter valid exit details and dates.'); return res.redirect('/offboarding'); }
    const employee = await Employee.findOne({ _id: req.body.employee, status: { $in: ['active', 'onboarding'] } });
    if (!employee || await ExitCase.exists({ employee: employee?._id, status: { $nin: ['closed', 'requested'] } })) { setFlash(res, 'This employee is unavailable or already has an active exit case.'); return res.redirect('/offboarding'); }
    const exit = await ExitCase.create({ employee: employee._id, type: req.body.type, reason: req.body.reason, noticeDate: req.body.noticeDate, lastWorkingDay: req.body.lastWorkingDay, status: 'open', requestedBy: req.user._id, clearanceItems: defaults() });
    await Employee.updateOne({ _id: employee._id }, { $set: { status: 'offboarding' } });
    await AuditLog.create({ actor: req.user._id, action: 'exit_opened', entityType: 'ExitCase', entityId: String(exit._id), reason: req.body.reason, metadata: { employee: String(employee._id) } });
    setFlash(res, 'Exit case opened and clearance assigned.'); return res.redirect('/offboarding');
  });

router.post('/resignation', pageRole('employee'), checkCsrf, body('reason').trim().isLength({ min: 3, max: 2000 }), body('noticeDate').custom(isDayKey), body('lastWorkingDay').custom(isDayKey), async (req, res) => {
  if (!validationResult(req).isEmpty() || req.body.lastWorkingDay < req.body.noticeDate) { setFlash(res, 'Enter a valid reason and notice dates.'); return res.redirect('/offboarding'); }
  const employee = await Employee.findOne({ user: req.user._id });
  if (!employee || await ExitCase.exists({ employee: employee?._id, status: { $nin: ['closed', 'requested'] } })) { setFlash(res, 'Your employee record is unavailable or already has an active exit case.'); return res.redirect('/offboarding'); }
  await ExitCase.create({ employee: employee._id, type: 'resignation', reason: req.body.reason, noticeDate: req.body.noticeDate, lastWorkingDay: req.body.lastWorkingDay, status: 'requested', requestedBy: req.user._id, clearanceItems: defaults() });
  setFlash(res, 'Resignation request sent to HR for review.'); return res.redirect('/offboarding');
});

router.post('/offboarding/:id/accept', pageRole('admin', 'hr_manager'), checkCsrf, async (req, res) => {
  const exit = await ExitCase.findOneAndUpdate({ _id: req.params.id, status: 'requested' }, { $set: { status: 'open', acceptedBy: req.user._id, acceptedAt: new Date() } }, { returnDocument: 'after' }).populate('employee');
  if (!exit) { setFlash(res, 'This resignation request is unavailable.'); return res.redirect('/offboarding'); }
  await Employee.updateOne({ _id: exit.employee._id }, { $set: { status: 'offboarding' } });
  await AuditLog.create({ actor: req.user._id, action: 'exit_request_accepted', entityType: 'ExitCase', entityId: String(exit._id) });
  setFlash(res, 'Resignation accepted; clearance is now active.'); return res.redirect('/offboarding');
});

router.post('/offboarding/:id/items/:key', pageRole('admin', 'hr_manager', ...exitOwners), checkCsrf, body('reason').optional({ values: 'falsy' }).trim().isLength({ max: 1000 }), async (req, res) => {
  const exit = await ExitCase.findById(req.params.id).populate('employee');
  if (!exit || !['open', 'clearance_in_progress'].includes(exit.status)) { setFlash(res, 'This clearance case is not open.'); return res.redirect('/offboarding'); }
  const item = exit.clearanceItems.find(task => task.key === req.params.key);
  if (!item || item.ownerRole !== req.user.role) { setFlash(res, 'You can only complete clearance assigned to your role.'); return res.redirect('/offboarding'); }
  if (item.key === 'assets' && await AssetAssignment.exists({ employee: exit.employee._id, returnedAt: { $exists: false } })) { setFlash(res, 'Return all assigned assets before completing asset clearance.'); return res.redirect('/offboarding'); }
  item.done = true; item.completedBy = req.user._id; item.completedAt = new Date(); item.reason = req.body.reason || '';
  exit.status = exit.clearanceItems.every(task => task.done) ? 'cleared' : 'clearance_in_progress'; await exit.save();
  setFlash(res, 'Clearance item updated.'); return res.redirect('/offboarding');
});

router.post('/offboarding/:id/close', pageRole('admin', 'hr_manager'), checkCsrf, body('reason').trim().isLength({ min: 3, max: 1000 }), async (req, res) => {
  if (!validationResult(req).isEmpty()) { setFlash(res, 'A closeout note is required.'); return res.redirect('/offboarding'); }
  const exit = await ExitCase.findById(req.params.id).populate('employee');
  if (!exit || exit.status !== 'cleared' || !exit.clearanceItems.every(item => item.done) || !exit.clearanceItems.find(item => item.key === 'final_pay')?.done || exit.lastWorkingDay > kampalaDayKey() || await AssetAssignment.exists({ employee: exit.employee._id, returnedAt: { $exists: false } })) { setFlash(res, 'Clear every item, return assigned assets, and wait until the last working day before closing.'); return res.redirect('/offboarding'); }
  exit.status = 'closed'; exit.closedBy = req.user._id; exit.closedAt = new Date(); await exit.save();
  await Employee.updateOne({ _id: exit.employee._id }, { $set: { status: 'exited' } });
  await AuditLog.create({ actor: req.user._id, action: 'exit_closed', entityType: 'ExitCase', entityId: String(exit._id), reason: req.body.reason, metadata: { employee: String(exit.employee._id) } });
  setFlash(res, 'Exit case closed and employee archived as exited.'); return res.redirect('/offboarding');
});

module.exports = router;
