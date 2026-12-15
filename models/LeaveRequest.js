const mongoose = require('mongoose');

const leaveRequestSchema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
  type: { type: String, enum: ['annual', 'sick', 'maternity', 'paternity', 'unpaid', 'compassionate'], required: true },
  startDate: { type: String, required: true },
  endDate: { type: String, required: true },
  workingDays: { type: Number, required: true, min: 1 },
  yearAllocations: [{ year: { type: Number, required: true }, days: { type: Number, required: true, min: 1 } }],
  reason: { type: String, trim: true, maxlength: 1000 },
  status: { type: String, enum: ['pending_manager', 'pending_hr', 'approved', 'rejected', 'cancelled'], default: 'pending_manager' },
  managerApprover: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
  hrApprover: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  managerComment: { type: String, trim: true, maxlength: 1000 },
  hrComment: { type: String, trim: true, maxlength: 1000 },
  rejectionComment: { type: String, trim: true, maxlength: 1000 },
  decidedAt: Date,
  cancelledAt: Date,
}, { timestamps: true });

leaveRequestSchema.index({ employee: 1, startDate: 1, endDate: 1 });
leaveRequestSchema.index({ status: 1, startDate: 1 });

module.exports = mongoose.model('LeaveRequest', leaveRequestSchema);
