const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const path = require('node:path');
const User = require('../models/User');
const Employee = require('../models/Employee');
const Salary = require('../models/Salary');
const Attendance = require('../models/Attendance');
const { maskSensitive, maskNumericIdentifiers } = require('../routes/pages/audit');

const salaryPayload = {
  baseSalaryUGX: 4200000,
  bankName: 'Example Bank',
  bankAccount: '1234567890',
  nssfNo: 'NSSF-987654',
};

test('audit output masks bank and account identifiers to their last four digits', () => {
  assert.equal(maskSensitive({ bankAccount: '1234567890' }).bankAccount, '••••7890');
  assert.equal(maskSensitive({ note: 'Account 1234-5678-9012 was updated.' }).note, 'Account ••••9012 was updated.');
  assert.equal(maskNumericIdentifiers('Reference ending 1234'), 'Reference ending 1234');
});

test('salary API exposes salary only to HR, payroll, and the employee themself', async t => {
  const originals = {
    findUser: User.findById,
    findEmployee: Employee.findOne,
    findSalary: Salary.findOne,
  };
  process.env.JWT_SECRET = 'salary-privacy-test-secret';

  User.findById = async id => ({ _id: String(id), role: String(id).split(':')[0], isActive: true, mustChangePassword: false });
  Employee.findOne = async ({ user }) => ({ _id: `employee:${user}` });
  Salary.findOne = async () => salaryPayload;

  const app = express();
  app.use('/api/employees', require('../routes/employees'));
  const server = app.listen(0);
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    User.findById = originals.findUser;
    Employee.findOne = originals.findEmployee;
    Salary.findOne = originals.findSalary;
  });
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/employees`;

  async function request(role, employeeId) {
    const token = jwt.sign({ id: `${role}:test-user`, role }, process.env.JWT_SECRET);
    return fetch(`${base}/${encodeURIComponent(employeeId)}/salary`, { headers: { authorization: `Bearer ${token}` } });
  }

  for (const role of ['hr_manager', 'payroll_officer']) {
    const response = await request(role, 'employee:someone-else');
    assert.equal(response.status, 200, `${role} should read payroll data`);
    assert.deepEqual(await response.json(), salaryPayload);
  }

  const own = await request('employee', 'employee:employee:test-user');
  assert.equal(own.status, 200, 'an employee should read their own salary');
  assert.deepEqual(await own.json(), salaryPayload);
  const applicantOwn = await request('applicant', 'employee:applicant:test-user');
  assert.equal(applicantOwn.status, 403, 'a non-employee account linked to a record must not read compensation');

  for (const role of ['admin', 'line_manager', 'recruiter', 'asset_officer', 'applicant']) {
    const response = await request(role, 'employee:someone-else');
    assert.equal(response.status, 403, `${role} must not read another employee's salary`);
    assert.doesNotMatch(await response.text(), /1234567890|NSSF-987654|4200000/);
  }
});

test('employee profile HTML omits salary fields for roles without salary access', async t => {
  const originals = {
    findUser: User.findById,
    findEmployee: Employee.findOne,
    findEmployeeById: Employee.findById,
    employeeExists: Employee.exists,
    findSalary: Salary.findOne,
  };
  process.env.JWT_SECRET = 'salary-profile-test-secret';

  User.findById = async id => ({ _id: String(id), role: String(id).split(':')[0], name: 'Test User', isActive: true, mustChangePassword: false });
  Employee.findOne = async ({ user }) => ({ _id: `employee:${user}` });
  Employee.exists = async ({ _id, user }) => String(_id) === `employee:${user}`;
  Employee.findById = id => {
    const employee = { _id: String(id), firstName: 'Test', lastName: 'Person', employeeNo: 'EMP0001', manager: 'employee:line_manager:test-user', status: 'active' };
    return { populate: async () => employee };
  };
  Salary.findOne = async () => salaryPayload;

  const app = express();
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, '..', 'views'));
  app.use(cookieParser());
  app.use('/', require('../routes/pages/employees'));
  const server = app.listen(0);
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    User.findById = originals.findUser;
    Employee.findOne = originals.findEmployee;
    Employee.findById = originals.findEmployeeById;
    Employee.exists = originals.employeeExists;
    Salary.findOne = originals.findSalary;
  });
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/employees`;
  async function get(role, employeeId) {
    const token = jwt.sign({ id: `${role}:test-user`, role }, process.env.JWT_SECRET);
    return fetch(`${base}/${encodeURIComponent(employeeId)}`, { headers: { cookie: `token=${token}` } });
  }

  for (const role of ['hr_manager', 'payroll_officer']) {
    const response = await get(role, 'target');
    assert.equal(response.status, 200, `${role} should view compensation`);
    assert.match(await response.text(), /4200000|1234567890|NSSF-987654/);
  }
  const own = await get('employee', 'employee:employee:test-user');
  assert.equal(own.status, 200);
  assert.match(await own.text(), /4200000|1234567890|NSSF-987654/);
  const applicantOwn = await get('applicant', 'employee:applicant:test-user');
  assert.equal(applicantOwn.status, 200, 'a linked non-employee can see their non-compensation profile');
  assert.doesNotMatch(await applicantOwn.text(), /4200000|1234567890|NSSF-987654|Compensation/);

  const teamProfile = await get('line_manager', 'target');
  assert.equal(teamProfile.status, 200, 'line managers can view a direct report');
  assert.doesNotMatch(await teamProfile.text(), /4200000|1234567890|NSSF-987654|Compensation/);
  const adminProfile = await get('admin', 'target');
  assert.equal(adminProfile.status, 200, 'admins can view the non-compensation profile');
  assert.doesNotMatch(await adminProfile.text(), /4200000|1234567890|NSSF-987654|Compensation/);
  for (const role of ['recruiter', 'asset_officer', 'applicant']) {
    const response = await get(role, 'target');
    assert.equal(response.status, 403, `${role} should not receive another employee profile`);
    assert.doesNotMatch(await response.text(), /4200000|1234567890|NSSF-987654/);
  }
});

test('dashboard renders for admin, HR, line manager, and employee roles without a database', async t => {
  const originals = {
    findUser: User.findById,
    countUsers: User.countDocuments,
    findEmployee: Employee.findOne,
    findEmployees: Employee.find,
    countEmployees: Employee.countDocuments,
    findAttendance: Attendance.findOne,
    attendanceExists: Attendance.exists,
  };
  process.env.JWT_SECRET = 'dashboard-role-test-secret';
  User.findById = async id => ({ _id: String(id), role: String(id).split(':')[0], name: 'Demo Person', isActive: true, mustChangePassword: false });
  User.countDocuments = async () => 4;
  Employee.findOne = query => ({ populate: async () => ({ _id: `employee:${query.user}`, firstName: 'Demo', lastName: 'Person', department: 'Operations', jobTitle: 'Team Lead', status: 'active', manager: null }) });
  Employee.find = () => ({ sort: () => ({ select: async () => [] }) });
  Employee.countDocuments = async () => 4;
  Attendance.findOne = async () => null;
  Attendance.exists = async () => false;

  const app = express();
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, '..', 'views'));
  app.use(cookieParser());
  app.use('/', require('../routes/pages'));
  const server = app.listen(0);
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    User.findById = originals.findUser;
    User.countDocuments = originals.countUsers;
    Employee.findOne = originals.findEmployee;
    Employee.find = originals.findEmployees;
    Employee.countDocuments = originals.countEmployees;
    Attendance.findOne = originals.findAttendance;
    Attendance.exists = originals.attendanceExists;
  });
  await new Promise(resolve => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}/dashboard`;
  for (const role of ['admin', 'hr_manager', 'line_manager', 'employee']) {
    const token = jwt.sign({ id: `${role}:test-user`, role }, process.env.JWT_SECRET);
    const response = await fetch(url, { headers: { cookie: `token=${token}` } });
    assert.equal(response.status, 200, `${role} dashboard should render`);
    assert.match(await response.text(), /StaffHub|Overview|YOUR PEOPLE|YOUR WORKSPACE/i);
  }
});

test('personal payslip routes reject every non-employee role', async t => {
  const originalFindEmployee = Employee.findOne;
  Employee.findOne = async () => null;
  const app = express();
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, '..', 'views'));
  app.use((req, res, next) => {
    req.user = { _id: 'test-user', role: req.headers['x-test-role'], name: 'Demo User' };
    res.locals.csrf = 'test-csrf';
    res.locals.currentPath = req.path;
    next();
  });
  app.use('/', require('../routes/pages/payroll'));
  const server = app.listen(0);
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    Employee.findOne = originalFindEmployee;
  });
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const employee = await fetch(`${base}/my-payslips`, { headers: { 'x-test-role': 'employee' } });
  assert.equal(employee.status, 200);
  for (const role of ['admin', 'hr_manager', 'recruiter', 'line_manager', 'payroll_officer', 'asset_officer', 'applicant']) {
    for (const url of ['/my-payslips', '/my-payslips/not-their-slip']) {
      const response = await fetch(`${base}${url}`, { headers: { 'x-test-role': role } });
      assert.equal(response.status, 403, `${role} must not use the employee payslip page`);
      assert.doesNotMatch(await response.text(), /UGX|gross|net|bankAccount|NSSF/);
    }
  }
});
