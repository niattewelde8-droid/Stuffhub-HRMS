const express = require('express');
const { body, validationResult } = require('express-validator');
const Asset = require('../../models/Asset');
const AssetAssignment = require('../../models/AssetAssignment');
const Employee = require('../../models/Employee');
const AuditLog = require('../../models/AuditLog');
const { pageLoginRequired, pageRole } = require('../../middleware/pageAuth');
const { checkCsrf, setFlash } = require('../../utils/pages');

const router = express.Router(); router.use(pageLoginRequired);
const custodians = pageRole('admin', 'asset_officer');

router.get('/assets', async (req, res) => {
  if (['admin', 'asset_officer'].includes(req.user.role)) {
    const assets = await Asset.find().sort('tag');
    const employees = await Employee.find({ status: { $ne: 'exited' } }).select('employeeNo firstName lastName').sort('employeeNo');
    const activeAssignments = await AssetAssignment.find({ returnedAt: { $exists: false } }).populate('employee', 'firstName lastName employeeNo').populate('asset', 'tag name');
    return res.render('assets/list', { title: 'Company assets', user: req.user, assets, employees, activeAssignments });
  }
  if (req.user.role === 'employee') {
    const employee = await Employee.findOne({ user: req.user._id });
    const assignments = employee ? await AssetAssignment.find({ employee: employee._id, returnedAt: { $exists: false } }).populate('asset').sort({ assignedAt: -1 }) : [];
    return res.render('assets/mine', { title: 'My assets', user: req.user, assignments });
  }
  if (req.user.role === 'line_manager') {
    const manager = await Employee.findOne({ user: req.user._id });
    const reports = manager ? await Employee.find({ manager: manager._id }).select('_id firstName lastName employeeNo') : [];
    const assignments = reports.length ? await AssetAssignment.find({ employee: { $in: reports.map(e => e._id) }, returnedAt: { $exists: false } }).populate('employee', 'firstName lastName employeeNo').populate('asset', 'tag name category').sort({ assignedAt: -1 }) : [];
    return res.render('assets/team', { title: 'Team assets', user: req.user, assignments });
  }
  return res.status(403).render('error', { title: 'Access denied', message: 'You do not have permission to view assets.', user: req.user });
});

router.post('/assets', custodians, checkCsrf, body('name').trim().isLength({ min: 2, max: 120 }), body('category').trim().isLength({ min: 2, max: 80 }), body('serial').optional({ values: 'falsy' }).trim().isLength({ max: 120 }), async (req, res) => {
  if (!validationResult(req).isEmpty()) { setFlash(res, 'Enter a valid asset name and category.'); return res.redirect('/assets'); }
  const seq = (await Asset.countDocuments()) + 1;
  try { await Asset.create({ tag: `AST-${String(seq).padStart(4, '0')}`, name: req.body.name, category: req.body.category, serial: req.body.serial, purchaseDate: req.body.purchaseDate || undefined }); }
  catch (error) { if (error.code === 11000) { setFlash(res, 'Asset tag collision; retry the registration.'); return res.redirect('/assets'); } throw error; }
  setFlash(res, 'Asset registered.'); return res.redirect('/assets');
});

router.post('/assets/:id/assign', custodians, checkCsrf, body('employee').isMongoId(), async (req, res) => {
  if (!validationResult(req).isEmpty()) { setFlash(res, 'Choose a valid employee.'); return res.redirect('/assets'); }
  const [asset, employee] = await Promise.all([Asset.findById(req.params.id), Employee.findOne({ _id: req.body.employee, status: { $ne: 'exited' } })]);
  if (!asset || asset.status !== 'available' || !employee) { setFlash(res, 'The asset or employee is unavailable.'); return res.redirect('/assets'); }
  try {
    const assignment = await AssetAssignment.create({ asset: asset._id, employee: employee._id, assignedBy: req.user._id });
    asset.status = 'assigned'; await asset.save();
    await AuditLog.create({ actor: req.user._id, action: 'asset_assigned', entityType: 'AssetAssignment', entityId: String(assignment._id), metadata: { assetTag: asset.tag, employee: String(employee._id) } });
  } catch (error) { if (error.code === 11000) { setFlash(res, 'This asset already has an active assignment.'); return res.redirect('/assets'); } throw error; }
  setFlash(res, 'Asset assigned. The employee can acknowledge receipt in My assets.'); return res.redirect('/assets');
});

router.post('/assets/assignments/:id/acknowledge', pageRole('employee'), checkCsrf, async (req, res) => {
  const employee = await Employee.findOne({ user: req.user._id });
  const assignment = employee ? await AssetAssignment.findOneAndUpdate({ _id: req.params.id, employee: employee._id, returnedAt: { $exists: false }, acknowledgedAt: { $exists: false } }, { $set: { acknowledgedAt: new Date() } }, { returnDocument: 'after' }) : null;
  setFlash(res, assignment ? 'Asset receipt acknowledged.' : 'This active assignment is not available to acknowledge.'); return res.redirect('/assets');
});

router.post('/assets/assignments/:id/return', custodians, checkCsrf, body('condition').isIn(['good', 'damaged', 'lost']), body('notes').optional({ values: 'falsy' }).trim().isLength({ max: 1000 }), async (req, res) => {
  if (!validationResult(req).isEmpty()) { setFlash(res, 'Choose a return condition.'); return res.redirect('/assets'); }
  const assignment = await AssetAssignment.findOne({ _id: req.params.id, returnedAt: { $exists: false } }).populate('asset');
  if (!assignment) { setFlash(res, 'Active assignment not found.'); return res.redirect('/assets'); }
  const returnedAt = new Date();
  const updated = await AssetAssignment.findOneAndUpdate({ _id: assignment._id, returnedAt: { $exists: false } }, { $set: { returnedAt, returnCondition: req.body.condition, receivedBy: req.user._id, notes: req.body.notes || '' } }, { returnDocument: 'after' });
  if (!updated) { setFlash(res, 'This asset was already returned.'); return res.redirect('/assets'); }
  assignment.asset.status = req.body.condition === 'good' ? 'available' : req.body.condition; await assignment.asset.save();
  await AuditLog.create({ actor: req.user._id, action: 'asset_returned', entityType: 'AssetAssignment', entityId: String(assignment._id), reason: req.body.notes || req.body.condition, metadata: { assetTag: assignment.asset.tag, condition: req.body.condition } });
  setFlash(res, 'Asset return recorded.'); return res.redirect('/assets');
});

router.get('/assets/:id/history', custodians, async (req, res) => {
  const asset = await Asset.findById(req.params.id);
  if (!asset) return res.status(404).render('error', { title: 'Asset not found', message: 'Asset not found.', user: req.user });
  const history = await AssetAssignment.find({ asset: asset._id }).populate('employee', 'employeeNo firstName lastName').populate('assignedBy', 'name').populate('receivedBy', 'name').sort({ assignedAt: -1 });
  res.render('assets/history', { title: `${asset.tag} history`, user: req.user, asset, history });
});
router.get('/employees/:id/assets', async (req, res) => {
  const target = await Employee.findById(req.params.id);
  if (!target) return res.status(404).render('error', { title: 'Employee not found', message: 'Employee record not found.', user: req.user });
  const own = Boolean(await Employee.exists({ _id: target._id, user: req.user._id }));
  const manager = req.user.role === 'line_manager' ? await Employee.findOne({ user: req.user._id }) : null;
  const managed = Boolean(manager && String(target.manager) === String(manager._id));
  if (!own && !managed && !['admin', 'asset_officer', 'hr_manager'].includes(req.user.role)) return res.status(403).render('error', { title: 'Access denied', message: 'You do not have permission to view this asset history.', user: req.user });
  const history = await AssetAssignment.find({ employee: target._id }).populate('asset', 'tag name category').sort({ assignedAt: -1 });
  res.render('assets/employee-history', { title: 'Employee asset history', user: req.user, employee: target, history });
});
module.exports = router;
