require('dotenv').config();
const express = require('express');
const session = require('express-session');
const flash   = require('connect-flash');
const path    = require('path');
const fs      = require('fs');
const { initDB } = require('./database');

const app = express();

// Ensure runtime directories exist
['uploads', 'pdfs', 'data'].forEach(dir => {
  const p = path.join(__dirname, dir);
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
});

// View engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Static files
app.use(express.static(path.join(__dirname, 'public')));

// Body parsing
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(express.json({ limit: '10mb' }));

// Session
app.use(session({
  secret: process.env.SESSION_SECRET || 'remote-access-default-secret-change-me',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    maxAge: 8 * 60 * 60 * 1000   // 8 hours
  }
}));

app.use(flash());

// Template locals
app.use((req, res, next) => {
  res.locals.success = req.flash('success');
  res.locals.error   = req.flash('error');
  res.locals.user    = req.session.user || null;
  res.locals.appName = process.env.APP_NAME || 'Remote Access Portal';
  next();
});

// Routes
app.use('/auth',  require('./routes/auth'));
app.use('/admin', require('./routes/admin'));
app.use('/',      require('./routes/computers'));
app.use('/',      require('./routes/form'));

// 404
app.use((req, res) => {
  res.status(404).render('404', { title: 'Page Not Found' });
});

// Error handler
app.use((err, req, res, _next) => {
  console.error(err.stack);
  res.status(500).render('404', { title: 'Server Error', message: 'An internal error occurred.' });
});

const PORT = process.env.PORT || 3000;

(async () => {
  try {
    await initDB();
    app.listen(PORT, () => {
      console.log(`\n✓ Remote Access Portal running at http://localhost:${PORT}`);
      console.log(`  First time? Visit: http://localhost:${PORT}/auth/setup\n`);
    });
  } catch (err) {
    console.error('Startup error:', err);
    process.exit(1);
  }
})();
