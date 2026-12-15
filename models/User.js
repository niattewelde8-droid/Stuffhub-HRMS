const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const ROLES = [
  'admin', 'hr_manager', 'recruiter', 'line_manager',
  'payroll_officer', 'asset_officer', 'employee', 'applicant',
];

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ROLES, default: 'applicant' },
  isActive: { type: Boolean, default: true },
  mustChangePassword: { type: Boolean, default: false },
  hiredFromApplication: { type: mongoose.Schema.Types.ObjectId, ref: 'Application', unique: true, sparse: true },
}, { timestamps: true });

userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 10);
});

userSchema.methods.matchPassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

module.exports = mongoose.model('User', userSchema);
