require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { deactivateDueAccounts } = require('./utils/offboarding');

const app = express();
app.use(cors());
app.use(helmet());
app.use(cookieParser());
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(async (req, res, next) => {
  try { if (mongoose.connection.readyState === 1) await deactivateDueAccounts(); } catch (error) { console.error('Offboarding check failed:', error.message); }
  next();
});
app.use('/api/auth', require('./routes/auth'));

app.use('/api/employees', require('./routes/employees'));
app.use('/api/users', require('./routes/users'));
app.set('view engine', 'ejs');
app.set('views', './views');
app.use(express.static('public'));

app.get('/api/health', (req, res) => {
  res.json({ status: 'StaffHub API is running' });
});
app.use('/', require('./routes/pages'));
app.use('/', require('./routes/pages/employees'));

const PORT = process.env.PORT || 5000;

if (process.env.MONGO_URI) {
  mongoose.connect(process.env.MONGO_URI)
    .then(() => {
      console.log('MongoDB connected');
      const exitJob = setInterval(() => deactivateDueAccounts().catch(error => console.error('Offboarding schedule failed:', error.message)), 24 * 60 * 60 * 1000);
      exitJob.unref();
    })
    .catch((err) => console.error('MongoDB error:', err.message));
} else {
  console.log('No MONGO_URI yet - running without database');
}
app.listen(PORT, () => console.log('Server running on port ' + PORT));
