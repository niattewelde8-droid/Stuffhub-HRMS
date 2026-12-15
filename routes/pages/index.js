const express = require('express');
const { body, validationResult } = require('express-validator');
const { rateLimit } = require('express-rate-limit');
const jwt = require('jsonwebtoken');
const User = require('../../models/User');
const Employee = require('../../models/Employee');
const Attendance = require('../../models/Attendance');
const LeaveDay = require('../../models/LeaveDay');
const { loadPageUser, pageLoginRequired, pageRole } = require('../../middleware/pageAuth');
const { csrfToken, checkCsrf, flash, setFlash } = require('../../utils/pages');
const { formatKampala, kampalaDayKey } = require('../../utils/time');
const { isWorkingDay } = require('../../utils/attendance');
const router = express.Router();
router.use(loadPageUser, csrfToken, flash);
router.use((req, res, next) => { res.locals.currentPath = req.path; next(); });
const loginLimiter = rateLimit({ windowMs: 60000, limit: 5, standardHeaders: true, legacyHeaders: false });
const tokenFor = user => jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '1d' });

router.get('/', (req, res) => res.redirect(req.user ? '/dashboard' : '/login'));
router.get('/login', (req, res) => res.render('auth/login', { title: 'Sign in', user: req.user }));
router.post('/login', loginLimiter, checkCsrf, body('email').isEmail().normalizeEmail(), body('password').isLength({ min: 1 }), async (req, res) => {
  const valid = validationResult(req).isEmpty();
  const user = valid ? await User.findOne({ email: req.body.email }).select('+password') : null;
  if (!user || !user.isActive || !(await user.matchPassword(req.body.password))) { setFlash(res, 'Email or password is incorrect.'); return res.redirect('/login'); }
  res.cookie('token', tokenFor(user), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 86400000 });
  res.redirect(user.mustChangePassword ? '/change-password' : '/dashboard');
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
router.get('/dashboard', pageLoginRequired, async (req, res) => {
  const employee = await Employee.findOne({ user: req.user._id }).populate('manager', 'employeeNo firstName lastName');
  const attendanceDayKey = kampalaDayKey();
  const attendanceToday = employee ? await Attendance.findOne({ employee: employee._id, dayKey: attendanceDayKey }) : null;
  const onLeaveToday = employee ? Boolean(await Attendance.exists({ employee: employee._id, dayKey: attendanceDayKey, status: 'on_leave' })) : false;
  const isManager = req.user.role === 'line_manager';
  const scope = isManager ? (employee ? { manager: employee._id } : { _id: null }) : {};
  const canSeeCompany = ['admin', 'hr_manager'].includes(req.user.role);
  const [total, onboarding, active, offboarding, exited, userAccounts, team] = await Promise.all([
    Employee.countDocuments(scope),
    Employee.countDocuments({ ...scope, status: 'onboarding' }),
    Employee.countDocuments({ ...scope, status: 'active' }),
    Employee.countDocuments({ ...scope, status: 'offboarding' }),
    Employee.countDocuments({ ...scope, status: 'exited' }),
    canSeeCompany ? User.countDocuments() : Promise.resolve(null),
    isManager ? Employee.find({ ...scope, status: { $ne: 'exited' } }).sort('employeeNo').select('employeeNo firstName lastName department jobTitle status') : Promise.resolve([]),
  ]);
  const stats = { total, onboarding, active, offboarding, exited, userAccounts };
  res.render('dashboard', { title: 'Dashboard', user: req.user, employee, stats, team, canSeeCompany, isManager, attendanceToday, attendanceDayKey, attendanceIsWorkingDay: isWorkingDay(attendanceDayKey), onLeaveToday, formatKampala });
});

router.use(require('./admin'));
router.use(require('./recruitment'));
router.use(require('./attendance'));
router.use(require('./leave'));
router.use(require('./payroll'));
router.use(require('./assets'));
router.use(require('./offboarding'));
router.use(require('./audit'));
module.exports = router;
