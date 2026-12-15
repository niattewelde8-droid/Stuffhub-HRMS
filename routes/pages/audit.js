const express = require('express');
const AuditLog = require('../../models/AuditLog');
const { pageLoginRequired, pageRole } = require('../../middleware/pageAuth');
const router = express.Router();

const maskNumericIdentifiers = value => String(value).replace(/\b\d[\d\s.-]{6,}\d\b/g, match => {
  const digits = match.replace(/\D/g, '');
  return digits.length >= 8 ? `••••${digits.slice(-4)}` : match;
});
const maskSensitive = value => {
  if (Array.isArray(value)) return value.map(maskSensitive);
  if (typeof value === 'string') return maskNumericIdentifiers(value);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => {
    if (/bank(account|number)|account(number)?|nssf/i.test(key) && item) {
      const digits = String(item).replace(/\D/g, ''); return [key, digits.length ? `••••${digits.slice(-4)}` : '••••'];
    }
    return [key, maskSensitive(item)];
  }));
};

router.get('/admin/audit', pageLoginRequired, pageRole('admin'), async (req, res) => {
  const filter = {};
  if (req.query.action) filter.action = String(req.query.action).slice(0, 100);
  if (req.query.entityType) filter.entityType = String(req.query.entityType).slice(0, 80);
  if (req.query.start || req.query.end) {
    filter.createdAt = {};
    if (req.query.start && /^\d{4}-\d{2}-\d{2}$/.test(req.query.start)) filter.createdAt.$gte = new Date(`${req.query.start}T00:00:00Z`);
    if (req.query.end && /^\d{4}-\d{2}-\d{2}$/.test(req.query.end)) filter.createdAt.$lte = new Date(`${req.query.end}T23:59:59Z`);
    if (!Object.keys(filter.createdAt).length) delete filter.createdAt;
  }
  const entries = await AuditLog.find(filter).populate('actor', 'name email').sort({ createdAt: -1 }).limit(300).lean();
  res.render('admin/audit', { title: 'Audit log', user: req.user, entries: entries.map(entry => ({ ...entry, reason: maskNumericIdentifiers(entry.reason || ''), metadata: maskSensitive(entry.metadata || {}) })) });
});

router.get('/search', pageLoginRequired, async (req, res) => {
  const query = String(req.query.q || '').trim().slice(0, 100);
  let employees = []; let vacancies = []; let applications = []; let assets = [];
  if (query) {
    const regex = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const Employee = require('../../models/Employee');
    const roles = req.user.role;
    const statusFilter = req.query.status === 'exited' && ['admin', 'hr_manager', 'payroll_officer'].includes(roles) ? 'exited' : { $ne: 'exited' };
    if (['admin', 'hr_manager', 'payroll_officer', 'asset_officer'].includes(roles)) employees = await Employee.find({ status: statusFilter, $or: [{ firstName: regex }, { lastName: regex }, { employeeNo: regex }, { department: regex }] }).select('employeeNo firstName lastName department status').limit(30);
    else if (roles === 'line_manager') {
      const manager = await Employee.findOne({ user: req.user._id });
      employees = manager ? await Employee.find({ manager: manager._id, status: { $ne: 'exited' }, $or: [{ firstName: regex }, { lastName: regex }, { employeeNo: regex }, { department: regex }] }).select('employeeNo firstName lastName department status').limit(30) : [];
    } else if (roles === 'employee') employees = await Employee.find({ user: req.user._id, $or: [{ firstName: regex }, { lastName: regex }, { employeeNo: regex }] }).select('employeeNo firstName lastName department status').limit(5);
    if (['recruiter', 'hr_manager'].includes(roles)) {
      const Vacancy = require('../../models/Vacancy'); const Application = require('../../models/Application');
      vacancies = await Vacancy.find({ $or: [{ title: regex }, { department: regex }] }).select('title department slug status').limit(20);
      applications = await Application.find({ $or: [{ applicantName: regex }, { email: regex }, { referenceCode: regex }] }).select('applicantName status referenceCode').limit(20);
    }
    if (roles === 'asset_officer' || roles === 'admin') {
      const Asset = require('../../models/Asset'); assets = await Asset.find({ $or: [{ tag: regex }, { name: regex }, { category: regex }] }).select('tag name category status').limit(20);
    }
  }
  res.render('search/results', { title: 'Search', user: req.user, query, employees, vacancies, applications, assets });
});

module.exports = router;
module.exports.maskSensitive = maskSensitive;
module.exports.maskNumericIdentifiers = maskNumericIdentifiers;
