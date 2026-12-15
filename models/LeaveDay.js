const mongoose = require('mongoose');

// A unique reservation per employee and date prevents overlapping active leave
// requests, including concurrent submissions.
const leaveDaySchema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
  request: { type: mongoose.Schema.Types.ObjectId, ref: 'LeaveRequest', required: true },
  dayKey: { type: String, required: true },
}, { timestamps: true });

leaveDaySchema.index({ employee: 1, dayKey: 1 }, { unique: true });
leaveDaySchema.index({ request: 1 });

module.exports = mongoose.model('LeaveDay', leaveDaySchema);
