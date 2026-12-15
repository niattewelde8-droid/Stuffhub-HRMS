const mongoose = require('mongoose');
const payrollRunSchema = new mongoose.Schema({
  year: { type: Number, required: true },
  month: { type: Number, required: true, min: 1, max: 12 },
  status: { type: String, enum: ['draft', 'submitted', 'approved', 'locked'], default: 'draft' },
  preparedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  lockedAt: Date,
}, { timestamps: true });
payrollRunSchema.index({ year: 1, month: 1 }, { unique: true });
module.exports = mongoose.model('PayrollRun', payrollRunSchema);
