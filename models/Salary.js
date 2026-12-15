const mongoose = require('mongoose');

const salarySchema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', unique: true, required: true },
  baseSalaryUGX: { type: Number, required: true },
  allowances: [{ name: { type: String, required: true, trim: true }, amount: { type: Number, required: true, min: 0 } }],
  bankName: { type: String, trim: true, maxlength: 100 },
  bankAccount: { type: String, trim: true, maxlength: 40 },
  nssfNo: { type: String, trim: true, maxlength: 40 },
}, { timestamps: true });

module.exports = mongoose.model('Salary', salarySchema);
