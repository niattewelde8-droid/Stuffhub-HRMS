const mongoose = require('mongoose');

const leaveBalanceSchema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
  year: { type: Number, required: true },
  type: { type: String, enum: ['annual', 'sick', 'maternity', 'paternity', 'unpaid', 'compassionate'], required: true },
  allocated: { type: Number, min: 0, default: 0 },
  used: { type: Number, min: 0, default: 0 },
  pending: { type: Number, min: 0, default: 0 },
}, { timestamps: true });

leaveBalanceSchema.index({ employee: 1, year: 1, type: 1 }, { unique: true });

module.exports = mongoose.model('LeaveBalance', leaveBalanceSchema);
