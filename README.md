# Remote Access Portal

A full-featured web application for managing remote access requests.

## Features

- 📝 Public form for external users to submit access requests
- 🔧 Admin form builder — customize fields without code
- 🔔 Email notifications when new requests arrive
- ✅ Approve / ❌ Reject submissions with notes
- 📄 Auto-generate PDF with Thai support after approval
- 🔢 Unique document codes (e.g. `RAR-202605-00001`)
- 🔒 Admin login with secure session

---

## Step 1 — Install Node.js

Download and install Node.js (LTS version) from:
https://nodejs.org/en/download

After installing, restart your terminal/PowerShell.

---

## Step 2 — Install Dependencies

```powershell
cd C:\claude\remote-access-app
npm install
```

> ⚠️ This downloads ~300MB because Puppeteer includes a headless Chrome
> for PDF generation. Only needed once.

---

## Step 3 — Configure Environment

Edit the `.env` file (already copied from `.env.example`):

```env
PORT=3000
SESSION_SECRET=pick-a-long-random-string-here
APP_NAME=Remote Access Portal
APP_URL=http://localhost:3000

# Email (optional — leave blank to disable)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
SMTP_FROM=Remote Access Portal <your-email@gmail.com>
```

**Gmail App Password:**  
Go to: Google Account → Security → 2-Step Verification → App Passwords

---

## Step 4 — Run Locally

```powershell
npm start
```

Open http://localhost:3000

**First time:** go to http://localhost:3000/auth/setup to create your admin account.

---

## Step 5 — Deploy Online (Railway)

Railway is free for small projects and requires no credit card.

1. Create account at https://railway.app
2. Install Railway CLI:
   ```powershell
   npm install -g @railway/cli
   railway login
   ```
3. From project directory:
   ```powershell
   cd C:\claude\remote-access-app
   railway init
   railway up
   ```
4. Set environment variables in Railway dashboard:
   - `SESSION_SECRET` → a long random string
   - `NODE_ENV` → production
   - `APP_URL` → your Railway URL (e.g. https://your-app.up.railway.app)
   - SMTP settings (optional)

5. Your app will be live at the Railway URL!

---

## Alternative: Deploy to Render (free)

1. Create account at https://render.com
2. New → Web Service → Upload this folder or connect GitHub
3. Build command: `npm install`
4. Start command: `npm start`
5. Add environment variables in Render dashboard

---

## Usage Guide

### For External Users
- Visit the site URL
- Fill out the form and submit
- They receive a reference number

### For Admin
1. Go to `/auth/login`
2. Dashboard shows pending requests
3. **Form Builder** → customize fields (add, remove, reorder, Thai labels)
4. **Settings** → set organization name + notification email
5. Click a submission → Approve or Reject with notes
6. On Approval: PDF auto-generates with document code
7. Download PDF from the submission page

---

## File Structure

```
remote-access-app/
├── server.js          ← Main entry point
├── database.js        ← SQLite setup
├── .env               ← Your configuration
├── routes/
│   ├── auth.js        ← Login/logout/setup
│   ├── admin.js       ← Admin dashboard, builder, submissions
│   └── form.js        ← Public form
├── utils/
│   ├── pdf.js         ← PDF generation (Puppeteer + Thai font)
│   └── email.js       ← Email notifications
├── views/             ← EJS templates
├── public/            ← CSS, JS assets
├── data/              ← SQLite database (auto-created)
└── pdfs/              ← Generated PDFs (auto-created)
```

---

## Document Code Format

`RAR-YYYYMM-NNNNN`

- `RAR` — Remote Access Request
- `202605` — Year and Month
- `00001` — Auto-incrementing sequence

---

## Thai Language Support

- Form labels support both Thai and English
- PDF uses **Sarabun** Google Font for full Thai rendering
- Admin can set Thai labels in Form Builder
