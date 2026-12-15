const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
  // Calendar day in Africa/Kampala; timestamps below remain UTC Date values.
  dayKey: { type: String, required: true },
  checkInAt: { type: Date },
  checkOutAt: { type: Date },
  status: { type: String, enum: ['present', 'on_leave'], default: 'present' },
  isLate: { type: Boolean, default: false },
  minutesLate: { type: Number, default: 0, min: 0 },
}, { timestamps: true });

// A staff member can have one attendance record per Kampala working day.
attendanceSchema.index({ employee: 1, dayKey: 1 }, { unique: true });

module.exports = mongoose.model('Attendance', attendanceSchema);
