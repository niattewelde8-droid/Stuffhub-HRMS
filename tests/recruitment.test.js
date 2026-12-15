const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('node:path');
const Vacancy = require('../models/Vacancy');

test('public careers and status lookup render without login', async t => {
  const originalFind = Vacancy.find;
  Vacancy.find = () => ({ sort: async () => [] });
  const app = express();
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, '..', 'views'));
  app.use(cookieParser());
  app.use('/', require('../routes/pages'));
  const server = app.listen(0);
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    Vacancy.find = originalFind;
  });
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const route of ['/careers', '/application-status']) {
    const response = await fetch(`${base}${route}`, { redirect: 'manual' });
    assert.equal(response.status, 200, `${route} should be public`);
    assert.doesNotMatch(response.headers.get('location') || '', /login/);
  }
});
