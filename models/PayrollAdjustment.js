const mongoose = require('mongoose');
const payrollAdjustmentSchema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
  reason: { type: String, required: true, trim: true, maxlength: 1000 },
  amount: { type: Number, required: true },
  appliedRun: { type: mongoose.Schema.Types.ObjectId, ref: 'PayrollRun' },
}, { timestamps: true });
payrollAdjustmentSchema.index({ employee: 1, appliedRun: 1 });
module.exports = mongoose.model('PayrollAdjustment', payrollAdjustmentSchema);
