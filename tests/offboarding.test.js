const test = require('node:test');
const assert = require('node:assert/strict');
const ExitCase = require('../models/ExitCase');
const Employee = require('../models/Employee');
const User = require('../models/User');
const { deactivateDueAccounts } = require('../utils/offboarding');

test('due-date deactivation is repeatable and limited to active linked accounts', async t => {
  const originals = {
    findExits: ExitCase.find,
    findEmployees: Employee.find,
    updateEmployees: Employee.updateMany,
    updateUsers: User.updateMany,
  };
  let userUpdates = 0;
  let employeeUpdates = 0;
  let includeDueEmployee = true;
  ExitCase.find = () => ({ select: async () => [{ employee: 'employee-1' }] });
  Employee.find = () => ({ select: async () => includeDueEmployee ? [{ _id: 'employee-1', user: 'user-1' }] : [] });
  Employee.updateMany = async () => { employeeUpdates += 1; };
  User.updateMany = async filter => { userUpdates += 1; assert.equal(filter.isActive, true); };
  t.after(() => {
    ExitCase.find = originals.findExits;
    Employee.find = originals.findEmployees;
    Employee.updateMany = originals.updateEmployees;
    User.updateMany = originals.updateUsers;
  });

  assert.equal(await deactivateDueAccounts(), 1);
  includeDueEmployee = false;
  assert.equal(await deactivateDueAccounts(), 0);
  assert.equal(userUpdates, 1);
  assert.equal(employeeUpdates, 1);
});
