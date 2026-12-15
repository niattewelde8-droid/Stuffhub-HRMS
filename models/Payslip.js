const mongoose = require('mongoose');
const payslipSchema = new mongoose.Schema({
  run: { type: mongoose.Schema.Types.ObjectId, ref: 'PayrollRun', required: true },
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
  year: { type: Number, required: true }, month: { type: Number, required: true },
  basic: { type: Number, required: true }, allowances: { type: Number, required: true }, gross: { type: Number, required: true },
  unpaidLeaveDeduction: { type: Number, required: true }, absenceDeduction: { type: Number, required: true },
  paye: { type: Number, required: true }, employeeNssf: { type: Number, required: true }, employerNssf: { type: Number, required: true },
  otherDeductions: { type: Number, required: true }, net: { type: Number, required: true },
}, { timestamps: true, versionKey: false });
payslipSchema.index({ run: 1, employee: 1 }, { unique: true });
module.exports = mongoose.model('Payslip', payslipSchema);
