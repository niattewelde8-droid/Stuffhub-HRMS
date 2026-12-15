const ExitCase = require('../models/ExitCase');
const Employee = require('../models/Employee');
const User = require('../models/User');
const { kampalaDayKey } = require('./time');

async function deactivateDueAccounts() {
  const due = await ExitCase.find({ lastWorkingDay: { $lte: kampalaDayKey() }, status: { $ne: 'requested' } }).select('employee');
  const employeeIds = due.map(item => item.employee);
  if (!employeeIds.length) return 0;
  const employees = await Employee.find({ _id: { $in: employeeIds }, status: { $ne: 'exited' } }).select('_id user');
  const users = employees.map(item => item.user).filter(Boolean);
  if (users.length) await User.updateMany({ _id: { $in: users }, isActive: true }, { $set: { isActive: false } });
  if (employees.length) await Employee.updateMany({ _id: { $in: employees.map(item => item._id) }, status: { $ne: 'exited' } }, { $set: { status: 'exited' } });
  return employees.length;
}
module.exports = { deactivateDueAccounts };
