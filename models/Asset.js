const mongoose = require('mongoose');
const assetSchema = new mongoose.Schema({
  tag: { type: String, required: true, unique: true, uppercase: true, trim: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  category: { type: String, required: true, trim: true, maxlength: 80 },
  serial: { type: String, trim: true, maxlength: 120 },
  purchaseDate: Date,
  status: { type: String, enum: ['available', 'assigned', 'damaged', 'lost', 'retired'], default: 'available' },
}, { timestamps: true });
module.exports = mongoose.model('Asset', assetSchema);
