const express = require('express');
const Employee = require('../models/Employee');
const Salary = require('../models/Salary');
const { protect, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

// Find the logged-in user's own employee record
const myRecord = (req) => Employee.findOne({ user: req.user._id });

// Create an employee (HR only)
router.post('/', requireRole('admin', 'hr_manager'), async (req, res) => {
  try {
    const count = await Employee.countDocuments();
    const employeeNo = 'EMP' + String(count + 1).padStart(4, '0');
    const emp = await Employee.create({ ...req.body, employeeNo });
    res.status(201).json(emp);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// List employees. HR sees all, line managers see only their team.
router.get('/', requireRole('admin', 'hr_manager', 'payroll_officer', 'line_manager'), async (req, res) => {
  try {
    let filter = {};
    if (req.user.role === 'line_manager') {
      const me = await myRecord(req);
      if (!me) return res.json([]);
      filter = { manager: me._id };
    }
    res.json(await Employee.find(filter).sort('employeeNo'));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// One employee: HR/payroll, their manager, or the person themself
router.get('/:id', async (req, res) => {
  try {
    const emp = await Employee.findById(req.params.id);
    if (!emp) return res.status(404).json({ message: 'Not found' });
    const role = req.user.role;
    let allowed = ['admin', 'hr_manager', 'payroll_officer'].includes(role);
    const me = await myRecord(req);
    if (me && String(me._id) === String(emp._id)) allowed = true;
    if (role === 'line_manager' && me && String(emp.manager) === String(me._id)) allowed = true;
    if (!allowed) return res.status(403).json({ message: 'You do not have permission' });
    res.json(emp);
  } catch (err) {
    res.status(400).json({ message: 'Invalid id' });
  }
});

// Update job details (HR only)
router.put('/:id', requireRole('admin', 'hr_manager'), async (req, res) => {
  try {
    const emp = await Employee.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!emp) return res.status(404).json({ message: 'Not found' });
    res.json(emp);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Salary: HR and payroll can set it; only they and the employee can read it
router.put('/:id/salary', requireRole('hr_manager', 'payroll_officer'), async (req, res) => {
  try {
    const salary = await Salary.findOneAndUpdate(
      { employee: req.params.id },
      { ...req.body, employee: req.params.id },
      { new: true, upsert: true, runValidators: true }
    );
    res.json(salary);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.get('/:id/salary', async (req, res) => {
  try {
    const me = await myRecord(req);
    const isSelf = me && String(me._id) === req.params.id;
    const isPayroll = ['hr_manager', 'payroll_officer'].includes(req.user.role);
    if (!isSelf && !isPayroll) {
      return res.status(403).json({ message: 'You do not have permission' });
    }
    const salary = await Salary.findOne({ employee: req.params.id });
    if (!salary) return res.status(404).json({ message: 'No salary set' });
    res.json(salary);
  } catch (err) {
    res.status(400).json({ message: 'Invalid id' });
  }
});

module.exports = router;
