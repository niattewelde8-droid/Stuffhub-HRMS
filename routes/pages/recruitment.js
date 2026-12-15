const express = require('express');
const crypto = require('crypto');
const { body, validationResult } = require('express-validator');
const Vacancy = require('../../models/Vacancy');
const Application = require('../../models/Application');
const Interview = require('../../models/Interview');
const Offer = require('../../models/Offer');
const Employee = require('../../models/Employee');
const User = require('../../models/User');
const Salary = require('../../models/Salary');
const LeaveBalance = require('../../models/LeaveBalance');
const OnboardingChecklist = require('../../models/OnboardingChecklist');
const AuditLog = require('../../models/AuditLog');
const { pageLoginRequired, pageRole } = require('../../middleware/pageAuth');
const { checkCsrf, setFlash } = require('../../utils/pages');
const { dayjs, timeZone, kampalaDayKey } = require('../../utils/time');
const { annualAllowances } = require('../../config/leave');

const router = express.Router();
const staff = pageRole('recruiter', 'hr_manager');
const slugify = value => value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70);
const publicVacancy = vacancy => vacancy && vacancy.status === 'published' && vacancy.closingDate >= kampalaDayKey();

router.get('/careers', async (req, res) => {
  const vacancies = await Vacancy.find({ status: 'published', closingDate: { $gte: kampalaDayKey() } }).sort({ closingDate: 1 });
  res.render('recruitment/careers', { title: 'Careers', vacancies });
});
router.get('/careers/:slug', async (req, res) => {
  const vacancy = await Vacancy.findOne({ slug: req.params.slug });
  if (!publicVacancy(vacancy)) return res.status(404).render('error', { title: 'Vacancy closed', message: 'This vacancy is no longer accepting applications.', user: req.user || null });
  res.render('recruitment/vacancy', { title: vacancy.title, vacancy });
});
router.post('/careers/:slug/apply', checkCsrf,
  body('applicantName').trim().isLength({ min: 2, max: 120 }), body('email').isEmail().normalizeEmail(),
  body('phone').optional({ values: 'falsy' }).trim().isLength({ max: 40 }),
  body('cvLink').isURL({ protocols: ['http', 'https'], require_protocol: true }).isLength({ max: 2048 }),
  body('coverNote').optional({ values: 'falsy' }).trim().isLength({ max: 5000 }), async (req, res) => {
    const vacancy = await Vacancy.findOne({ slug: req.params.slug });
    if (!publicVacancy(vacancy)) return res.status(404).render('error', { title: 'Vacancy closed', message: 'This vacancy is no longer accepting applications.', user: req.user || null });
    if (!validationResult(req).isEmpty()) { setFlash(res, 'Enter your name, a valid email and an https CV link.'); return res.redirect(`/careers/${vacancy.slug}`); }
    try {
      const referenceCode = crypto.randomBytes(6).toString('hex').toUpperCase();
      const application = await Application.create({ vacancy: vacancy._id, applicantName: req.body.applicantName, email: req.body.email, phone: req.body.phone, cvLink: req.body.cvLink, coverNote: req.body.coverNote, referenceCode });
      return res.render('recruitment/submitted', { title: 'Application received', referenceCode: application.referenceCode });
    } catch (error) {
      if (error.code === 11000) { setFlash(res, 'You have already applied for this vacancy.'); return res.redirect(`/careers/${vacancy.slug}`); }
      throw error;
    }
  });

router.get('/application-status', (req, res) => res.render('recruitment/status', { title: 'Application status', application: null, lookupAttempted: false }));
router.post('/application-status', checkCsrf, body('email').isEmail().normalizeEmail(), body('referenceCode').trim().isLength({ min: 8, max: 20 }), async (req, res) => {
  const application = validationResult(req).isEmpty() ? await Application.findOne({ email: req.body.email, referenceCode: req.body.referenceCode.toUpperCase() }).populate('vacancy', 'title') : null;
  res.render('recruitment/status', { title: 'Application status', application, lookupAttempted: true });
});

router.use(pageLoginRequired);
router.get('/recruitment', staff, async (req, res) => {
  const vacancies = await Vacancy.find().sort({ createdAt: -1 });
  const applications = await Application.find().populate('vacancy', 'title department').sort({ createdAt: -1 });
  const offers = await Offer.find({ createdBy: req.user._id }).select('application proposedMonthlySalaryUGX status');
  const hrOffers = req.user.role === 'hr_manager' ? await Offer.find().select('application proposedMonthlySalaryUGX status createdBy') : [];
  const visibleOffers = req.user.role === 'hr_manager' ? hrOffers : offers;
  res.render('recruitment/pipeline', { title: 'Recruitment', user: req.user, vacancies, applications, offers: visibleOffers });
});

router.get('/recruitment/board', staff, async (req, res) => {
  const applications = await Application.find().populate('vacancy', 'title department').sort({ createdAt: -1 });
  const stages = ['submitted', 'shortlisted', 'interview', 'offered', 'hired', 'rejected', 'withdrawn'];
  res.render('recruitment/board', { title: 'Candidate pipeline', user: req.user, applications, stages });
});

router.get('/recruitment/applications/:id', staff, async (req, res) => {
  const application = await Application.findById(req.params.id).populate('vacancy', 'title department');
  if (!application) return res.status(404).render('error', { title: 'Application not found', message: 'Application not found.', user: req.user });
  const interviews = await Interview.find({ application: application._id }).populate('interviewers', 'name').sort({ scheduledAt: -1 });
  const offer = req.user.role === 'hr_manager' ? await Offer.findOne({ application: application._id }) : await Offer.findOne({ application: application._id, createdBy: req.user._id });
  res.render('recruitment/application', { title: application.applicantName, user: req.user, application, interviews, offer });
});

router.get('/recruitment/department', pageRole('line_manager'), async (req, res) => {
  const manager = await Employee.findOne({ user: req.user._id });
  const department = manager && manager.department;
  const vacancies = department ? await Vacancy.find({ department }).select('title department status closingDate') : [];
  const applications = vacancies.length ? await Application.find({ vacancy: { $in: vacancies.map(v => v._id) } }).select('applicantName status vacancy createdAt').populate('vacancy', 'title department') : [];
  res.render('recruitment/department', { title: 'Department candidates', user: req.user, department, vacancies, applications });
});

router.post('/recruitment/vacancies', staff, checkCsrf,
  body('title').trim().isLength({ min: 2, max: 120 }), body('department').trim().isLength({ min: 2, max: 100 }),
  body('description').trim().isLength({ min: 10, max: 10000 }), body('requirements').optional({ values: 'falsy' }).trim().isLength({ max: 10000 }),
  body('closingDate').isISO8601({ strict: true }), body('status').isIn(['draft', 'published']), async (req, res) => {
    if (!validationResult(req).isEmpty() || req.body.closingDate < kampalaDayKey()) { setFlash(res, 'Check the vacancy details and closing date.'); return res.redirect('/recruitment'); }
    const baseSlug = slugify(req.body.title); let slug = baseSlug; let suffix = 1;
    while (await Vacancy.exists({ slug })) { suffix += 1; slug = `${baseSlug}-${suffix}`; }
    await Vacancy.create({ title: req.body.title, department: req.body.department, description: req.body.description, requirements: req.body.requirements, closingDate: req.body.closingDate, status: req.body.status, slug });
    setFlash(res, 'Vacancy saved.'); return res.redirect('/recruitment');
  });

const transitions = { submitted: ['shortlisted', 'rejected'], shortlisted: ['interview', 'rejected'], interview: ['rejected'], offered: ['rejected'], rejected: [], hired: [], withdrawn: [] };
router.post('/recruitment/applications/:id/status', staff, checkCsrf,
  body('status').isIn(['shortlisted', 'interview', 'offered', 'rejected']), body('reason').optional({ values: 'falsy' }).trim().isLength({ max: 1000 }), async (req, res) => {
    const application = await Application.findById(req.params.id);
    if (!application || !transitions[application.status]?.includes(req.body.status) || (req.body.status === 'rejected' && !req.body.reason?.trim())) { setFlash(res, 'That status change is not allowed. A rejection requires a reason.'); return res.redirect('/recruitment'); }
    application.status = req.body.status; if (req.body.status === 'rejected') application.rejectionReason = req.body.reason;
    await application.save(); setFlash(res, 'Application updated.'); return res.redirect('/recruitment');
  });

router.post('/recruitment/applications/:id/interviews', staff, checkCsrf,
  body('scheduledAt').isISO8601(), body('score').optional({ values: 'falsy' }).isInt({ min: 0, max: 100 }), body('notes').optional({ values: 'falsy' }).trim().isLength({ max: 5000 }), async (req, res) => {
    if (!validationResult(req).isEmpty()) { setFlash(res, 'Enter a valid interview date and score.'); return res.redirect('/recruitment'); }
    const application = await Application.findById(req.params.id);
    if (!application || !['shortlisted', 'interview'].includes(application.status)) { setFlash(res, 'Shortlist the applicant before scheduling an interview.'); return res.redirect('/recruitment'); }
    await Interview.create({ application: application._id, scheduledAt: dayjs.tz(req.body.scheduledAt, timeZone).toDate(), interviewers: [req.user._id], notes: req.body.notes, score: req.body.score || undefined });
    application.status = 'interview'; await application.save(); setFlash(res, 'Interview scheduled.'); return res.redirect('/recruitment');
  });

router.post('/recruitment/vacancies/:id/close', staff, checkCsrf, async (req, res) => {
  const vacancy = await Vacancy.findByIdAndUpdate(req.params.id, { $set: { status: 'closed' } }, { returnDocument: 'after' });
  setFlash(res, vacancy ? 'Vacancy closed.' : 'Vacancy not found.'); return res.redirect('/recruitment');
});

router.post('/recruitment/applications/:id/offers', staff, checkCsrf,
  body('jobTitle').trim().isLength({ min: 2, max: 120 }), body('startDate').isISO8601(), body('salaryUGX').isInt({ min: 0 }), async (req, res) => {
    if (!validationResult(req).isEmpty()) { setFlash(res, 'Enter a valid offer title, start date and whole-number salary.'); return res.redirect('/recruitment'); }
    const application = await Application.findById(req.params.id);
    if (!application || application.status !== 'interview') { setFlash(res, 'Only interviewed applicants can receive an offer.'); return res.redirect('/recruitment'); }
    try { await Offer.create({ application: application._id, createdBy: req.user._id, jobTitle: req.body.jobTitle, startDate: req.body.startDate, proposedMonthlySalaryUGX: Number(req.body.salaryUGX), status: 'pending_approval' }); }
    catch (error) { if (error.code === 11000) { setFlash(res, 'An offer already exists for this application.'); return res.redirect('/recruitment'); } throw error; }
    application.status = 'offered'; await application.save(); setFlash(res, 'Offer sent for HR approval.'); return res.redirect('/recruitment');
  });

router.post('/recruitment/offers/:id/approve', pageRole('hr_manager'), checkCsrf, async (req, res) => {
  const offer = await Offer.findById(req.params.id);
  if (!offer || offer.status !== 'pending_approval' || String(offer.createdBy) === String(req.user._id)) { setFlash(res, 'This offer is unavailable or you cannot approve your own offer.'); return res.redirect('/recruitment'); }
  offer.status = 'approved'; offer.approvedBy = req.user._id; await offer.save();
  await AuditLog.create({ actor: req.user._id, action: 'offer_approved', entityType: 'Offer', entityId: String(offer._id), metadata: { application: String(offer.application) } });
  setFlash(res, 'Offer approved.'); return res.redirect('/recruitment');
});

router.post('/recruitment/offers/:id/send', pageRole('recruiter', 'hr_manager'), checkCsrf, async (req, res) => {
  const offer = await Offer.findById(req.params.id);
  if (!offer || offer.status !== 'approved') { setFlash(res, 'Only approved offers can be marked as sent.'); return res.redirect('/recruitment'); }
  if (req.user.role === 'recruiter' && String(offer.createdBy) !== String(req.user._id)) { setFlash(res, 'You can only send your own offer.'); return res.redirect('/recruitment'); }
  offer.status = 'sent'; await offer.save(); return res.redirect('/recruitment');
});

router.post('/recruitment/offers/:id/hire', pageRole('hr_manager'), checkCsrf, async (req, res) => {
  const offer = await Offer.findById(req.params.id);
  if (!offer || !['approved', 'sent', 'accepted'].includes(offer.status)) { setFlash(res, 'An approved offer is required before hiring.'); return res.redirect('/recruitment'); }
  let employee = await Employee.findOne({ hiredFromApplication: offer.application });
  if (employee) { setFlash(res, 'This application has already been hired.'); return res.redirect('/recruitment'); }
  const application = await Application.findById(offer.application);
  if (!application || application.status === 'hired') { setFlash(res, 'This application has already been hired or is unavailable.'); return res.redirect('/recruitment'); }
  const tempPassword = crypto.randomBytes(12).toString('base64url');
  let account = await User.findOne({ email: application.email });
  if (account && account.role !== 'applicant' && !(account.role === 'employee' && String(account.hiredFromApplication || '') === String(application._id))) { setFlash(res, 'The applicant email is already assigned to another staff account. Resolve the account link before hiring.'); return res.redirect('/recruitment'); }
  if (!account) account = new User({ name: application.applicantName, email: application.email, password: tempPassword, role: 'employee', mustChangePassword: true, hiredFromApplication: application._id });
  else { account.password = tempPassword; account.role = 'employee'; account.mustChangePassword = true; account.isActive = true; account.hiredFromApplication = application._id; }
  await account.save();
  const names = application.applicantName.trim().split(/\s+/); const firstName = names.shift(); const lastName = names.join(' ') || firstName;
  try {
    employee = await Employee.create({ user: account._id, hiredFromApplication: application._id, employeeNo: `EMP${String((await Employee.countDocuments()) + 1).padStart(4, '0')}`, firstName, lastName, department: (await Vacancy.findById(application.vacancy))?.department, jobTitle: offer.jobTitle, startDate: offer.startDate, status: 'onboarding' });
    await Salary.findOneAndUpdate({ employee: employee._id }, { employee: employee._id, baseSalaryUGX: offer.proposedMonthlySalaryUGX, allowances: [] }, { upsert: true, returnDocument: 'after' });
    const year = Number(kampalaDayKey().slice(0, 4));
    await LeaveBalance.bulkWrite(Object.entries(annualAllowances).map(([type, allocated]) => ({ updateOne: { filter: { employee: employee._id, year, type }, update: { $setOnInsert: { employee: employee._id, year, type, allocated } }, upsert: true } })), { ordered: false });
    const dueDate = offer.startDate;
    await OnboardingChecklist.findOneAndUpdate({ employee: employee._id }, { $setOnInsert: { employee: employee._id, tasks: [
      { key: 'contract', label: 'Contract signed', ownerRole: 'hr_manager', dueDate }, { key: 'records', label: 'Employee records complete', ownerRole: 'hr_manager', dueDate },
      { key: 'assets', label: 'Issue laptop or ID', ownerRole: 'asset_officer', dueDate }, { key: 'orientation', label: 'Team orientation completed', ownerRole: 'line_manager', dueDate },
      { key: 'payroll', label: 'Bank and NSSF details verified', ownerRole: 'payroll_officer', dueDate },
    ] } }, { upsert: true, returnDocument: 'after' });
    application.status = 'hired'; await application.save(); offer.status = 'accepted'; offer.employee = employee._id; await offer.save();
    await AuditLog.create({ actor: req.user._id, action: 'employee_hired', entityType: 'Application', entityId: String(application._id), metadata: { employee: String(employee._id), offer: String(offer._id) } });
    return res.render('recruitment/hired', { title: 'Employee hired', user: req.user, employee, tempPassword });
  } catch (error) {
    if (error.code === 11000 && await Employee.exists({ hiredFromApplication: application._id })) { setFlash(res, 'This application has already been hired.'); return res.redirect('/recruitment'); }
    throw error;
  }
});

router.get('/onboarding', pageLoginRequired, async (req, res) => {
  const role = req.user.role;
  const allowed = ['admin', 'hr_manager', 'asset_officer', 'line_manager', 'payroll_officer', 'employee'];
  if (!allowed.includes(role)) return res.status(403).render('error', { title: 'Access denied', message: 'You do not have permission to view onboarding.', user: req.user });
  let employee = null;
  if (role === 'employee') employee = await Employee.findOne({ user: req.user._id });
  const query = role === 'employee' ? { employee: employee?._id } : {};
  const checklists = await OnboardingChecklist.find(query).populate('employee', 'firstName lastName employeeNo').sort({ createdAt: -1 });
  if (!['admin', 'hr_manager', 'employee'].includes(role)) checklists.forEach(checklist => { checklist.tasks = checklist.tasks.filter(task => task.ownerRole === role); });
  res.render('recruitment/onboarding', { title: 'Onboarding', user: req.user, checklists });
});
router.post('/onboarding/:id/tasks/:key', pageLoginRequired, checkCsrf, async (req, res) => {
  const checklist = await OnboardingChecklist.findById(req.params.id).populate('employee');
  if (!checklist) { setFlash(res, 'Checklist not found.'); return res.redirect('/onboarding'); }
  const task = checklist.tasks.find(item => item.key === req.params.key);
  const selfEmployee = await Employee.findOne({ user: req.user._id });
  if (!task || task.ownerRole !== req.user.role || (req.user.role === 'employee' && String(selfEmployee?._id) !== String(checklist.employee._id))) { setFlash(res, 'You can only complete your own assigned onboarding tasks.'); return res.redirect('/onboarding'); }
  task.done = true; task.completedBy = req.user._id; task.completedAt = new Date(); await checklist.save();
  if (checklist.tasks.every(item => item.done)) await Employee.updateOne({ _id: checklist.employee._id }, { $set: { status: 'active' } });
  return res.redirect('/onboarding');
});

router.get('/change-password', pageLoginRequired, (req, res) => res.render('auth/change-password', { title: 'Change password', user: req.user }));
router.post('/change-password', pageLoginRequired, checkCsrf, body('password').isLength({ min: 8, max: 100 }), async (req, res) => {
  if (!validationResult(req).isEmpty()) { setFlash(res, 'Choose a password with at least 8 characters.'); return res.redirect('/change-password'); }
  const account = await User.findById(req.user._id).select('+password'); account.password = req.body.password; account.mustChangePassword = false; await account.save(); setFlash(res, 'Password updated.'); return res.redirect('/dashboard');
});

module.exports = router;
