const jwt = require('jsonwebtoken');
const User = require('../models/User');
exports.loadPageUser = async (req, res, next) => {
  req.user = null;
  try { if (req.cookies.token) { const decoded = jwt.verify(req.cookies.token, process.env.JWT_SECRET); req.user = await User.findById(decoded.id); if (!req.user || !req.user.isActive) req.user = null; } } catch { req.user = null; }
  res.locals.user = req.user; next();
};
exports.pageLoginRequired = (req, res, next) => req.user ? next() : res.redirect('/login');
exports.pageRole = (...roles) => (req, res, next) => roles.includes(req.user.role) ? next() : res.status(403).render('error', { title: 'Access denied', message: 'You do not have permission to view this page.', user: req.user });
