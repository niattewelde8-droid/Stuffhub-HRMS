const mongoose = require('mongoose');
const clearanceSchema = new mongoose.Schema({
  key: { type: String, required: true }, label: { type: String, required: true }, ownerRole: { type: String, required: true },
  done: { type: Boolean, default: false }, completedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, completedAt: Date,
  reason: { type: String, trim: true, maxlength: 1000 },
}, { _id: true });
const exitCaseSchema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
  type: { type: String, enum: ['resignation', 'termination', 'end_of_contract'], required: true },
  reason: { type: String, required: true, trim: true, maxlength: 2000 },
  noticeDate: { type: String, required: true }, lastWorkingDay: { type: String, required: true },
  status: { type: String, enum: ['requested', 'open', 'clearance_in_progress', 'cleared', 'closed'], default: 'open' },
  requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  acceptedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, acceptedAt: Date,
  closedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, closedAt: Date,
  clearanceItems: [clearanceSchema],
}, { timestamps: true });
exitCaseSchema.index({ employee: 1, status: 1 });
module.exports = mongoose.model('ExitCase', exitCaseSchema);
