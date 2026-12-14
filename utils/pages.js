const crypto = require('crypto');
exports.csrfToken = (req, res, next) => {
  const token = req.cookies.staffhub_csrf || crypto.randomBytes(24).toString('hex');
  if (!req.cookies.staffhub_csrf) res.cookie('staffhub_csrf', token, { sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
  res.locals.csrf = token;
  next();
};
exports.checkCsrf = (req, res, next) => req.cookies.staffhub_csrf && req.body._csrf === req.cookies.staffhub_csrf
  ? next() : res.status(403).render('error', { title: 'Request expired', message: 'Please reload the page and try again.', user: req.user || null });
exports.flash = (req, res, next) => { res.locals.flash = req.cookies.staffhub_flash || ''; res.clearCookie('staffhub_flash'); next(); };
exports.setFlash = (res, message) => res.cookie('staffhub_flash', message, { sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
