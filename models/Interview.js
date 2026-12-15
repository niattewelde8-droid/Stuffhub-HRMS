const mongoose = require('mongoose');
const interviewSchema = new mongoose.Schema({
  application: { type: mongoose.Schema.Types.ObjectId, ref: 'Application', required: true },
  scheduledAt: { type: Date, required: true },
  interviewers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  notes: { type: String, maxlength: 5000 },
  score: { type: Number, min: 0, max: 100 },
}, { timestamps: true });
interviewSchema.index({ application: 1, scheduledAt: 1 });
module.exports = mongoose.model('Interview', interviewSchema);
