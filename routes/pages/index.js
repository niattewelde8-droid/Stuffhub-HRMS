const express = require('express');
const { body, validationResult } = require('express-validator');
const { rateLimit } = require('express-rate-limit');
const jwt = require('jsonwebtoken');
const User = require('../../models/User');
const Employee = require('../../models/Employee');
const { loadPageUser, pageLoginRequired } = require('../../middleware/pageAuth');
const { csrfToken, checkCsrf, flash, setFlash } = require('../../utils/pages');
const router = express.Router();
router.use(loadPageUser, csrfToken, flash);
const loginLimiter = rateLimit({ windowMs: 60000, limit: 5, standardHeaders: true, legacyHeaders: false });
const tokenFor = user => jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '1d' });

router.get('/', (req, res) => res.redirect(req.user ? '/dashboard' : '/login'));
router.get('/login', (req, res) => res.render('auth/login', { title: 'Sign in', user: req.user }));
router.post('/login', loginLimiter, checkCsrf, body('email').isEmail().normalizeEmail(), body('password').isLength({ min: 1 }), async (req, res) => {
  const valid = validationResult(req).isEmpty();
  const user = valid ? await User.findOne({ email: req.body.email }).select('+password') : null;
  if (!user || !user.isActive || !(await user.matchPassword(req.body.password))) { setFlash(res, 'Email or password is incorrect.'); return res.redirect('/login'); }
  res.cookie('token', tokenFor(user), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 86400000 });
  res.redirect('/dashboard');
});
router.get('/register', (req, res) => res.render('auth/register', { title: 'Create account', user: req.user }));
router.post('/register', checkCsrf, body('name').trim().isLength({ min: 2, max: 100 }), body('email').isEmail().normalizeEmail(), body('password').isLength({ min: 8, max: 100 }), async (req, res) => {
  if (!validationResult(req).isEmpty()) { setFlash(res, 'Enter a name, valid email and password of at least 8 characters.'); return res.redirect('/register'); }
  try {
    const first = (await User.countDocuments()) === 0;
    const user = await User.create({ name: req.body.name, email: req.body.email, password: req.body.password, role: first ? 'admin' : 'applicant' });
    res.cookie('token', tokenFor(user), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 86400000 });
    res.redirect('/dashboard');
  } catch { setFlash(res, 'That email is already registered.'); res.redirect('/register'); }
});
router.post('/logout', checkCsrf, (req, res) => { res.clearCookie('token'); res.redirect('/login'); });
router.get('/dashboard', pageLoginRequired, async (req, res) => res.render('dashboard', { title: 'Dashboard', user: req.user, employee: await Employee.findOne({ user: req.user._id }) }));
module.exports = router;
