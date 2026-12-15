const mongoose = require('mongoose');
const assignmentSchema = new mongoose.Schema({
  asset: { type: mongoose.Schema.Types.ObjectId, ref: 'Asset', required: true },
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
  assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  assignedAt: { type: Date, default: Date.now }, acknowledgedAt: Date, returnedAt: Date,
  receivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  returnCondition: { type: String, enum: ['good', 'damaged', 'lost'] }, notes: { type: String, maxlength: 1000 },
}, { timestamps: true });
assignmentSchema.index({ asset: 1 }, { unique: true, partialFilterExpression: { returnedAt: { $exists: false } } });
assignmentSchema.index({ employee: 1, assignedAt: -1 });
module.exports = mongoose.model('AssetAssignment', assignmentSchema);
