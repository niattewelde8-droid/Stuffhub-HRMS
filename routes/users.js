const express = require('express');
const User = require('../models/User');
const { protect, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(protect, requireRole('admin'));

// List all users (admin only)
router.get('/', async (req, res) => {
  res.json(await User.find().select('name email role isActive'));
});

// Change a user's role (admin only)
router.put('/:id/role', async (req, res) => {
  try {
    const { role } = req.body;
    if (!User.schema.path('role').enumValues.includes(role)) {
      return res.status(400).json({ message: 'Invalid role' });
    }
    if (req.params.id === String(req.user._id)) {
      return res.status(400).json({ message: 'You cannot change your own role' });
    }
    const user = await User.findByIdAndUpdate(req.params.id, { role }, { returnDocument: 'after' })
      .select('name email role');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (err) {
    res.status(400).json({ message: 'Invalid id' });
  }
});

module.exports = router;
