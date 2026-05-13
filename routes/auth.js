const express  = require('express');
const router   = express.Router();
const bcrypt   = require('bcryptjs');
const { db }   = require('../database');

// GET /auth/login
router.get('/login', (req, res) => {
  if (req.session.user) return res.redirect('/admin');
  res.render('login', { title: 'Admin Login' });
});

// POST /auth/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    req.flash('error', 'Email and password are required.');
    return res.redirect('/auth/login');
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ? AND is_active = 1')
                 .get(email.toLowerCase().trim());

  if (!user || !(await bcrypt.compare(password, user.password))) {
    req.flash('error', 'Invalid email or password.');
    return res.redirect('/auth/login');
  }

  req.session.user = { id: user.id, email: user.email, full_name: user.full_name };
  res.redirect('/admin');
});

// GET /auth/logout
router.get('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/auth/login'));
});

// GET /auth/setup — first-time admin creation
router.get('/setup', (req, res) => {
  const count = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (count > 0) return res.redirect('/auth/login');
  res.render('setup', { title: 'Initial Setup' });
});

// POST /auth/setup
router.post('/setup', async (req, res) => {
  const count = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (count > 0) return res.redirect('/auth/login');

  const { email, password, full_name } = req.body;
  if (!email || !password || !full_name) {
    req.flash('error', 'All fields are required.');
    return res.redirect('/auth/setup');
  }
  if (password.length < 8) {
    req.flash('error', 'Password must be at least 8 characters.');
    return res.redirect('/auth/setup');
  }

  const hash = await bcrypt.hash(password, 12);
  db.prepare('INSERT INTO users (email, password, full_name) VALUES (?, ?, ?)')
    .run(email.toLowerCase().trim(), hash, full_name.trim());

  req.flash('success', 'Admin account created! Please log in.');
  res.redirect('/auth/login');
});

module.exports = router;
