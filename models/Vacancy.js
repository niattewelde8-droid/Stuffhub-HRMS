const mongoose = require('mongoose');
const vacancySchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 120 },
  department: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, required: true, maxlength: 10000 },
  requirements: { type: String, maxlength: 10000 },
  closingDate: { type: String, required: true },
  status: { type: String, enum: ['draft', 'published', 'closed'], default: 'draft' },
  slug: { type: String, required: true, unique: true, lowercase: true },
}, { timestamps: true });
module.exports = mongoose.model('Vacancy', vacancySchema);
