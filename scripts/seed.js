require('dotenv').config();
const crypto = require('crypto');
const mongoose = require('mongoose');
const User = require('../models/User');
const Employee = require('../models/Employee');
const Vacancy = require('../models/Vacancy');
const PayrollRun = require('../models/PayrollRun');
const { kampalaDayKey } = require('../utils/time');
const attendancePolicy = require('../config/attendance');

const demoUsers = [
  ['admin', 'demo.admin@staffhub.local', 'Demo Administrator'],
  ['hr_manager', 'demo.hr@staffhub.local', 'Demo HR Manager'],
  ['recruiter', 'demo.recruiter@staffhub.local', 'Demo Recruiter'],
  ['line_manager', 'demo.manager@staffhub.local', 'Demo Line Manager'],
  ['payroll_officer', 'demo.payroll@staffhub.local', 'Demo Payroll Officer'],
  ['asset_officer', 'demo.assets@staffhub.local', 'Demo Asset Officer'],
  ['employee', 'demo.employee@staffhub.local', 'Demo Employee'],
];

async function main() {
  if (!process.env.MONGO_URI) throw new Error('Set MONGO_URI in your local environment before running the seed script.');
  await mongoose.connect(process.env.MONGO_URI);
  const accounts = new Map();
  for (const [role, email, name] of demoUsers) {
    let account = await User.findOne({ email });
    if (!account) {
      const password = crypto.randomBytes(12).toString('base64url');
      account = await User.create({ role, email, name, password });
      console.log(`Created demo ${role} account: ${email} / ${password}`);
    } else {
      console.log(`Existing demo ${role} account preserved: ${email}`);
    }
    accounts.set(role, account);
  }

  const departments = ['People & Culture', 'Operations', 'Finance', 'Technology'];
  let manager = await Employee.findOne({ user: accounts.get('line_manager')._id });
  if (!manager) {
    manager = await Employee.create({ user: accounts.get('line_manager')._id, employeeNo: `EMP${String((await Employee.countDocuments()) + 1).padStart(4, '0')}`, firstName: 'Demo', lastName: 'Manager', department: departments[1], jobTitle: 'Team Lead', status: 'active' });
  }
  let employee = await Employee.findOne({ user: accounts.get('employee')._id });
  if (!employee) employee = await Employee.create({ user: accounts.get('employee')._id, employeeNo: `EMP${String((await Employee.countDocuments()) + 1).padStart(4, '0')}`, firstName: 'Demo', lastName: 'Employee', department: departments[1], jobTitle: 'Operations Associate', manager: manager._id, status: 'active', startDate: new Date() });

  const slug = 'demo-operations-associate';
  if (!await Vacancy.exists({ slug })) await Vacancy.create({ title: 'Operations Associate', department: departments[1], description: 'Support the day-to-day operations of a growing team.', requirements: 'Clear communication and reliable follow-through.', closingDate: kampalaDayKey(), status: 'published', slug });

  const today = kampalaDayKey(); const [year, month] = today.split('-').map(Number);
  if (!await PayrollRun.exists({ year, month })) await PayrollRun.create({ year, month, status: 'draft', preparedBy: accounts.get('payroll_officer')._id });
  console.log('Seed complete. Existing users and records were left unchanged.');
  console.log(`Attendance calendar is loaded from config/attendance.js (${attendancePolicy.holidays.length} public holiday dates).`);
}

main().catch(error => { console.error('Seed failed:', error.message); process.exitCode = 1; }).finally(async () => { await mongoose.disconnect(); });
