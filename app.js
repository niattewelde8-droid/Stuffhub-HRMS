require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');

const app = express();
app.use(cors());
app.use(helmet());
app.use(cookieParser());
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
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
    .then(() => console.log('MongoDB connected'))
    .catch((err) => console.error('MongoDB error:', err.message));
} else {
  console.log('No MONGO_URI yet - running without database');
}
app.listen(PORT, () => console.log('Server running on port ' + PORT));
