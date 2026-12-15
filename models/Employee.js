const mongoose = require('mongoose');

const employeeSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  employeeNo: { type: String, unique: true },
  firstName: { type: String, required: true },
  lastName: { type: String, required: true },
  phone: String,
  department: String,
  jobTitle: String,
  manager: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
  hiredFromApplication: { type: mongoose.Schema.Types.ObjectId, ref: 'Application', unique: true, sparse: true },
  startDate: Date,
  status: {
    type: String,
    enum: ['onboarding', 'active', 'offboarding', 'exited'],
    default: 'onboarding',
  },
}, { timestamps: true });

module.exports = mongoose.model('Employee', employeeSchema);
