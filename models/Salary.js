const mongoose = require('mongoose');

const salarySchema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', unique: true, required: true },
  baseSalaryUGX: { type: Number, required: true },
  bankName: String,
  bankAccount: String,
  nssfNo: String,
}, { timestamps: true });

module.exports = mongoose.model('Salary', salarySchema);
