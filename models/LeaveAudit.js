const mongoose = require('mongoose');

const leaveAuditSchema = new mongoose.Schema({
  request: { type: mongoose.Schema.Types.ObjectId, ref: 'LeaveRequest', required: true },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  action: { type: String, enum: ['manager_approved', 'hr_approved', 'rejected', 'cancelled'], required: true },
  comment: { type: String, trim: true, maxlength: 1000 },
  fromStatus: { type: String, required: true },
  toStatus: { type: String, required: true },
}, { timestamps: true });

leaveAuditSchema.index({ request: 1, createdAt: -1 });

module.exports = mongoose.model('LeaveAudit', leaveAuditSchema);
