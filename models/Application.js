const mongoose = require('mongoose');
const applicationSchema = new mongoose.Schema({
  vacancy: { type: mongoose.Schema.Types.ObjectId, ref: 'Vacancy', required: true },
  applicantName: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, lowercase: true, trim: true },
  phone: { type: String, trim: true, maxlength: 40 },
  cvLink: { type: String, required: true, trim: true, maxlength: 2048 },
  coverNote: { type: String, maxlength: 5000 },
  status: { type: String, enum: ['submitted', 'shortlisted', 'interview', 'offered', 'hired', 'rejected', 'withdrawn'], default: 'submitted' },
  rejectionReason: { type: String, maxlength: 1000 },
  referenceCode: { type: String, required: true, unique: true },
}, { timestamps: true });
applicationSchema.index({ vacancy: 1, email: 1 }, { unique: true });
module.exports = mongoose.model('Application', applicationSchema);
