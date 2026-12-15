const mongoose = require('mongoose');
const offerSchema = new mongoose.Schema({
  application: { type: mongoose.Schema.Types.ObjectId, ref: 'Application', required: true, unique: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  jobTitle: { type: String, required: true, trim: true },
  startDate: { type: Date, required: true },
  proposedMonthlySalaryUGX: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ['draft', 'pending_approval', 'approved', 'sent', 'accepted', 'declined'], default: 'draft' },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
}, { timestamps: true });
module.exports = mongoose.model('Offer', offerSchema);
