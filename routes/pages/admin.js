const express = require('express');
const { body, validationResult } = require('express-validator');
const User = require('../../models/User');
const Employee = require('../../models/Employee');
const { pageLoginRequired, pageRole } = require('../../middleware/pageAuth');
const { checkCsrf, setFlash } = require('../../utils/pages');

const router = express.Router();
router.get('/admin/users', pageLoginRequired, pageRole('admin'), async (req, res) => {
  const [users, employees] = await Promise.all([
    User.find().select('name email role isActive').sort('name'),
    Employee.find().select('employeeNo firstName lastName user').sort('employeeNo'),
  ]);
  res.render('admin/users', { title: 'User administration', user: req.user, users, employees, roles: User.schema.path('role').enumValues });
});

router.post('/admin/users/:id/role', pageLoginRequired, pageRole('admin'), checkCsrf,
  body('role').custom(value => User.schema.path('role').enumValues.includes(value)), async (req, res) => {
    if (!validationResult(req).isEmpty()) { setFlash(res, 'Choose a valid user role.'); return res.redirect('/admin/users'); }
    if (String(req.user._id) === req.params.id) { setFlash(res, 'You cannot change your own role.'); return res.redirect('/admin/users'); }
    try {
      const account = await User.findByIdAndUpdate(req.params.id, { role: req.body.role }, { returnDocument: 'after', runValidators: true });
      setFlash(res, account ? 'User role updated.' : 'User account not found.');
    } catch { setFlash(res, 'Could not update this user role.'); }
    res.redirect('/admin/users');
  });

router.post('/admin/users/:id/link', pageLoginRequired, pageRole('admin'), checkCsrf,
  body('employeeId').isMongoId(), async (req, res) => {
    if (!validationResult(req).isEmpty()) { setFlash(res, 'Choose a valid employee record.'); return res.redirect('/admin/users'); }
    const account = await User.findById(req.params.id);
    const employee = await Employee.findById(req.body.employeeId);
    if (!account || !employee) { setFlash(res, 'User or employee record not found.'); return res.redirect('/admin/users'); }
    const linked = await Employee.findOne({ user: account._id, _id: { $ne: employee._id } });
    const occupied = employee.user && String(employee.user) !== String(account._id);
    if (linked || occupied) { setFlash(res, 'That user or employee is already linked to another record.'); return res.redirect('/admin/users'); }
    employee.user = account._id;
    await employee.save();
    setFlash(res, 'User linked to employee record.');
    res.redirect('/admin/users');
  });

router.post('/admin/users/:id/status', pageLoginRequired, pageRole('admin'), checkCsrf,
  body('isActive').isIn(['true', 'false']), async (req, res) => {
    if (!validationResult(req).isEmpty()) { setFlash(res, 'Choose a valid account status.'); return res.redirect('/admin/users'); }
    try {
      const account = await User.findByIdAndUpdate(req.params.id, { isActive: req.body.isActive === 'true' }, { returnDocument: 'after', runValidators: true });
      setFlash(res, account ? 'User account status updated.' : 'User account not found.');
    } catch { setFlash(res, 'Could not update this user account.'); }
    res.redirect('/admin/users');
  });

module.exports = router;
