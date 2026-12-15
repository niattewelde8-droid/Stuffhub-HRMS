const mongoose = require('mongoose');
const checklistSchema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true, unique: true },
  tasks: [{ key: { type: String, required: true }, label: { type: String, required: true }, ownerRole: { type: String, required: true }, dueDate: Date, done: { type: Boolean, default: false }, completedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, completedAt: Date }],
}, { timestamps: true });
module.exports = mongoose.model('OnboardingChecklist', checklistSchema);
