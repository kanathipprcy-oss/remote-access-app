/**
 * SQLite via sql.js (pure WebAssembly — no native compilation needed).
 * Exports a `db` wrapper with the same .prepare().get/all/run API as better-sqlite3,
 * so all routes work unchanged.
 */
const path = require('path');
const fs   = require('fs');

const dbDir  = path.join(__dirname, 'data');
const dbFile = path.join(dbDir, 'app.db');

// Internal sql.js Database instance (set during initDB)
let _db;

// Persist the in-memory database to disk after every write
function save() {
  const data = _db.export();
  fs.writeFileSync(dbFile, Buffer.from(data));
}

// ── Wrapper that mimics better-sqlite3's synchronous API ──────────────────────
const db = {
  pragma() { /* sql.js ignores pragmas */ },

  exec(sql) {
    _db.exec(sql);
    save();
  },

  prepare(sql) {
    const isWrite = /^\s*(INSERT|UPDATE|DELETE|CREATE|DROP|ALTER|PRAGMA)/i.test(sql);

    return {
      // Return first row or undefined
      get(...args) {
        const params = flattenParams(args);
        const stmt   = _db.prepare(sql);
        try {
          stmt.bind(params);
          if (stmt.step()) return convertRow(stmt.getAsObject());
          return undefined;
        } finally { stmt.free(); }
      },

      // Return all rows
      all(...args) {
        const params  = flattenParams(args);
        const results = [];
        const stmt    = _db.prepare(sql);
        try {
          stmt.bind(params);
          while (stmt.step()) results.push(convertRow(stmt.getAsObject()));
          return results;
        } finally { stmt.free(); }
      },

      // Execute write and return { lastInsertRowid, changes }
      run(...args) {
        const params = flattenParams(args);
        _db.run(sql, params);
        const rowid = _db.exec('SELECT last_insert_rowid() AS id')[0]?.values[0][0] ?? 0;
        save();
        return { lastInsertRowid: rowid, changes: 1 };
      }
    };
  },

  // Wrap a function in a BEGIN/COMMIT transaction; returns the wrapped function
  transaction(fn) {
    return function (...args) {
      _db.run('BEGIN');
      try {
        const result = fn(...args);
        _db.run('COMMIT');
        save();
        return result;
      } catch (e) {
        _db.run('ROLLBACK');
        throw e;
      }
    };
  }
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function flattenParams(args) {
  // Called as .get(val1, val2) or .get([val1,val2]) — normalise to flat array
  if (args.length === 0) return [];
  if (args.length === 1 && Array.isArray(args[0])) return args[0];
  return args;
}

function convertRow(obj) {
  // sql.js returns numbers for INTEGER columns, already correct; just return
  return obj;
}

// ── Default form fields ───────────────────────────────────────────────────────

const defaultFields = JSON.stringify([
  { id:'f_name',     type:'text',     label:'Full Name',              label_th:'ชื่อ-นามสกุล',               placeholder:'John Doe',           required:true  },
  { id:'f_email',    type:'email',    label:'Email Address',          label_th:'อีเมล',                       placeholder:'john@example.com',   required:true  },
  { id:'f_phone',    type:'tel',      label:'Phone Number',           label_th:'เบอร์โทรศัพท์',              placeholder:'08X-XXX-XXXX',       required:true  },
  { id:'f_org',      type:'text',     label:'Organization / Company', label_th:'หน่วยงาน / บริษัท',         placeholder:'',                   required:true  },
  { id:'f_position', type:'text',     label:'Position / Title',       label_th:'ตำแหน่ง',                    placeholder:'',                   required:false },
  { id:'f_start',    type:'date',     label:'Access Start Date',      label_th:'วันที่เริ่มต้นการเข้าถึง',  placeholder:'',                   required:true  },
  { id:'f_end',      type:'date',     label:'Access End Date',        label_th:'วันที่สิ้นสุดการเข้าถึง',   placeholder:'',                   required:true  },
  { id:'f_purpose',  type:'textarea', label:'Purpose / Reason',       label_th:'วัตถุประสงค์ / เหตุผล',     placeholder:'กรุณาระบุเหตุผล...', required:true  }
]);

// ── Init ──────────────────────────────────────────────────────────────────────

async function initDB() {
  if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });

  const initSqlJs = require('sql.js');
  const SQL = await initSqlJs({
    locateFile: file => path.join(__dirname, 'node_modules', 'sql.js', 'dist', file)
  });

  _db = fs.existsSync(dbFile)
    ? new SQL.Database(fs.readFileSync(dbFile))
    : new SQL.Database();

  _db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      email      TEXT UNIQUE NOT NULL,
      password   TEXT NOT NULL,
      full_name  TEXT NOT NULL,
      is_active  INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS form_config (
      id                  INTEGER PRIMARY KEY AUTOINCREMENT,
      org_name            TEXT DEFAULT 'My Organization',
      form_title          TEXT DEFAULT 'Remote Access Request',
      form_title_th       TEXT DEFAULT 'แบบฟอร์มขอเข้าถึงระบบจากระยะไกล',
      form_description    TEXT DEFAULT 'Please fill in all required fields.',
      form_description_th TEXT DEFAULT 'กรุณากรอกข้อมูลให้ครบถ้วน',
      fields              TEXT NOT NULL DEFAULT '[]',
      notification_email  TEXT DEFAULT '',
      is_active           INTEGER DEFAULT 1,
      created_at          TEXT DEFAULT (datetime('now')),
      updated_at          TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS submissions (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      data            TEXT NOT NULL,
      submitter_name  TEXT,
      submitter_email TEXT,
      status          TEXT DEFAULT 'pending',
      admin_note      TEXT,
      document_code   TEXT UNIQUE,
      pdf_path        TEXT,
      reviewed_by     INTEGER,
      reviewed_at     TEXT,
      submitted_at    TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS seq_counter (
      id  INTEGER PRIMARY KEY,
      val INTEGER DEFAULT 0
    );
  `);

  // Seed form_config row if absent
  const cfg = db.prepare('SELECT id FROM form_config WHERE id = 1').get();
  if (!cfg) {
    db.prepare('INSERT INTO form_config (id, fields) VALUES (1, ?)').run(defaultFields);
  }

  // Seed sequence counter
  const seq = db.prepare('SELECT id FROM seq_counter WHERE id = 1').get();
  if (!seq) {
    db.prepare('INSERT INTO seq_counter (id, val) VALUES (1, 0)').run();
  }

  console.log('✓ Database initialized (sql.js)');
}

// ── Document code generator ───────────────────────────────────────────────────

function nextDocumentCode() {
  const now = new Date();
  const yr  = now.getFullYear();
  const mo  = String(now.getMonth() + 1).padStart(2, '0');

  const txn = db.transaction(() => {
    _db.run('UPDATE seq_counter SET val = val + 1 WHERE id = 1');
    return _db.exec('SELECT val FROM seq_counter WHERE id = 1')[0].values[0][0];
  });

  const seq = txn();
  return `RAR-${yr}${mo}-${String(seq).padStart(5, '0')}`;
}

module.exports = { db, initDB, nextDocumentCode };
