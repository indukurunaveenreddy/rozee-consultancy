'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

/**
 * Returns local calendar date in YYYY-MM-DD format.
 * @param {Date} [date]
 * @returns {string}
 */
function toLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Hashes a plaintext password with a random 16-byte salt using scrypt.
 * @param {string} password
 * @returns {string}
 */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

/**
 * Verifies a plaintext password against a stored scrypt hash in constant time.
 * @param {string} password
 * @param {string} storedHash
 * @returns {boolean}
 */
function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') {
    return false;
  }
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, hashHex] = parts;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) {
    return false;
  }
  return crypto.timingSafeEqual(expected, actual);
}

const DEFAULT_SETTINGS = {
  consultancy_name: 'Rozee Consultancy',
  tagline: 'Daily Verified Company Vacancies & Executive Placement Desk',
  hero_subtitle:
    'Fresh openings from partner employers updated daily by our recruitment desk. Inspect real-time vacancy counts, compensation bands, and apply directly with our consultants.',
  admin_display_name: 'Narayana Reddy Nangi',
  admin_title: 'Principal Recruitment Consultant',
  contact_email: 'admin@rozeeconsultancy.local',
  contact_phone: '7799442170',
  whatsapp_number: '7799442170',
  office_address: 'Office address pending — update anytime from Admin Settings',
  office_hours: 'Mon – Sat, 9:30 AM – 6:30 PM',
  about_summary:
    'Rozee Consultancy connects verified hiring companies with qualified candidates through daily updated vacancy dispatches, tailored screening, and direct interview scheduling.',
  is_default_admin_profile: '1',
};

/**
 * Resolves the root data directory (uses DATA_DIR when configured for mounted disks).
 * @returns {string}
 */
function getDefaultDataDir() {
  return process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.join(process.cwd(), 'data');
}

/**
 * Opens or initializes the SQLite database with schema and default admin/settings records.
 * Leaves the vacancies table empty so the admin publishes real daily company openings.
 * @param {string} [dbPath]
 * @returns {DatabaseSync}
 */
function createDatabase(dbPath) {
  const resolvedPath =
    dbPath || path.join(getDefaultDataDir(), 'consultancy.db');

  if (resolvedPath !== ':memory:') {
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  }

  const db = new DatabaseSync(resolvedPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (resolvedPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      email TEXT NOT NULL,
      full_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      is_default_password INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      admin_id INTEGER NOT NULL,
      csrf_token TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS vacancies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_name TEXT NOT NULL,
      company_sector TEXT NOT NULL,
      company_summary TEXT NOT NULL DEFAULT '',
      company_website TEXT NOT NULL DEFAULT '',
      role_title TEXT NOT NULL,
      vacancies_count INTEGER NOT NULL DEFAULT 1,
      location TEXT NOT NULL,
      work_mode TEXT NOT NULL DEFAULT 'On-site',
      employment_type TEXT NOT NULL DEFAULT 'Full-time',
      experience_range TEXT NOT NULL,
      salary_range TEXT NOT NULL,
      qualification TEXT NOT NULL DEFAULT '',
      skills TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL,
      apply_instructions TEXT NOT NULL DEFAULT '',
      hr_contact_internal TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Active',
      is_featured INTEGER NOT NULL DEFAULT 0,
      deadline_date TEXT NOT NULL DEFAULT '',
      verified_date TEXT NOT NULL,
      photo_filename TEXT NOT NULL DEFAULT '',
      photo_stored_name TEXT NOT NULL DEFAULT '',
      photo_mime TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_vacancies_status_verified
      ON vacancies (status, verified_date DESC, updated_at DESC);

    CREATE TABLE IF NOT EXISTS vacancy_files (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vacancy_id INTEGER NOT NULL,
      original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (vacancy_id) REFERENCES vacancies(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_vacancy_files_vacancy
      ON vacancy_files (vacancy_id, id ASC);

    CREATE TABLE IF NOT EXISTS applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vacancy_id INTEGER,
      vacancy_label TEXT NOT NULL DEFAULT 'General Registration',
      candidate_name TEXT NOT NULL,
      candidate_email TEXT NOT NULL,
      candidate_phone TEXT NOT NULL,
      candidate_city TEXT NOT NULL DEFAULT '',
      experience_years TEXT NOT NULL DEFAULT '',
      current_role TEXT NOT NULL DEFAULT '',
      skills TEXT NOT NULL DEFAULT '',
      resume_url TEXT NOT NULL DEFAULT '',
      resume_filename TEXT NOT NULL DEFAULT '',
      resume_stored_name TEXT NOT NULL DEFAULT '',
      resume_mime TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'New',
      admin_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (vacancy_id) REFERENCES vacancies(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_applications_status_created
      ON applications (status, created_at DESC);

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_username TEXT NOT NULL,
      action TEXT NOT NULL,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS direct_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL DEFAULT '',
      caption TEXT NOT NULL DEFAULT '',
      original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      posted_date TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_direct_images_posted_created
      ON direct_images (posted_date DESC, id DESC);
  `);

  // Safe schema migration for existing databases
  const vacCols = new Set(
    db.prepare('PRAGMA table_info(vacancies)').all().map((col) => col.name)
  );
  if (!vacCols.has('photo_filename')) {
    db.exec("ALTER TABLE vacancies ADD COLUMN photo_filename TEXT NOT NULL DEFAULT '';");
  }
  if (!vacCols.has('photo_stored_name')) {
    db.exec("ALTER TABLE vacancies ADD COLUMN photo_stored_name TEXT NOT NULL DEFAULT '';");
  }
  if (!vacCols.has('photo_mime')) {
    db.exec("ALTER TABLE vacancies ADD COLUMN photo_mime TEXT NOT NULL DEFAULT '';");
  }

  const appCols = new Set(
    db.prepare('PRAGMA table_info(applications)').all().map((col) => col.name)
  );
  if (!appCols.has('resume_filename')) {
    db.exec("ALTER TABLE applications ADD COLUMN resume_filename TEXT NOT NULL DEFAULT '';");
  }
  if (!appCols.has('resume_stored_name')) {
    db.exec("ALTER TABLE applications ADD COLUMN resume_stored_name TEXT NOT NULL DEFAULT '';");
  }
  if (!appCols.has('resume_mime')) {
    db.exec("ALTER TABLE applications ADD COLUMN resume_mime TEXT NOT NULL DEFAULT '';");
  }

  const now = new Date().toISOString();

  // Seed default settings if absent
  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)'
  );
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    insertSetting.run(key, value, now);
  }

  // Seed initial admin account if no admins exist
  const adminCount = db.prepare('SELECT COUNT(*) AS count FROM admins').get().count;
  if (adminCount === 0) {
    const initialPassword = process.env.ADMIN_INITIAL_PASSWORD || 'RozeeAdmin@2026';
    const initialUsername = process.env.ADMIN_INITIAL_USERNAME || 'admin';
    const initialEmail = process.env.ADMIN_INITIAL_EMAIL || DEFAULT_SETTINGS.contact_email;
    const isDefault = process.env.ADMIN_INITIAL_PASSWORD ? 0 : 1;

    db.prepare(
      `INSERT INTO admins (username, email, full_name, password_hash, is_default_password, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      initialUsername,
      initialEmail,
      DEFAULT_SETTINGS.admin_display_name,
      hashPassword(initialPassword),
      isDefault,
      now,
      now
    );
  }

  return db;
}

/**
 * Returns all consultancy settings as a plain key-value object.
 * @param {DatabaseSync} db
 * @returns {Record<string, string>}
 */
function getSettingsMap(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const map = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    map[row.key] = row.value;
  }
  return map;
}

/**
 * Records an admin audit trail event.
 * @param {DatabaseSync} db
 * @param {string} adminUsername
 * @param {string} action
 * @param {string} summary
 */
function logActivity(db, adminUsername, action, summary) {
  db.prepare(
    `INSERT INTO activity_logs (admin_username, action, summary, created_at)
     VALUES (?, ?, ?, ?)`
  ).run(adminUsername, action, summary, new Date().toISOString());
}

module.exports = {
  createDatabase,
  getDefaultDataDir,
  getSettingsMap,
  logActivity,
  hashPassword,
  verifyPassword,
  toLocalDateString,
  DEFAULT_SETTINGS,
};
