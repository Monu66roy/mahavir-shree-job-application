const express = require('express');
const path = require('path');
const crypto = require('crypto');
const { Pool } = require('pg');
const { buildPdf } = require('./pdfgen');

const app = express();
const PORT = Number(process.env.PORT || 3001);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@mahavirshree.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Admin@123';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const sessions = new Map();

if (IS_PRODUCTION && (!process.env.DATABASE_URL || !process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD)) {
  console.warn('WARNING: Production deployment should set DATABASE_URL, ADMIN_EMAIL and ADMIN_PASSWORD.');
}

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is required. Create a PostgreSQL database and set DATABASE_URL before starting.');
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
  max: Number(process.env.PGPOOL_MAX || 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
});

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS submissions (
      id BIGSERIAL PRIMARY KEY,
      "fullName" TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      department TEXT NOT NULL,
      "departmentOther" TEXT,
      "jobLevel" TEXT NOT NULL,
      "jobLevelOther" TEXT,
      "specificPosition" TEXT NOT NULL,
      "professionalSummary" TEXT NOT NULL,
      skills TEXT NOT NULL,
      "experienceRange" TEXT NOT NULL,
      "experienceDetails" TEXT NOT NULL,
      education TEXT NOT NULL,
      certifications TEXT,
      "langNepali" TEXT,
      "langEnglish" TEXT,
      "langHindi" TEXT,
      declaration TEXT,
      "submittedAt" TEXT NOT NULL
    )
  `);
}

function createSession(email) {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { email, expiresAt: Date.now() + SESSION_TTL_MS });
  return token;
}

function getSession(token) {
  const s = sessions.get(token);
  if (!s) return null;
  if (Date.now() > s.expiresAt) {
    sessions.delete(token);
    return null;
  }
  return s;
}

function requireAdmin(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7)
    : req.headers['x-admin-token'];
  const session = token ? getSession(token) : null;
  if (!session) return res.status(401).json({ error: 'Unauthorized. Please log in again.' });
  req.adminEmail = session.email;
  req.adminToken = token;
  next();
}

const COLUMNS = [
  'id', 'fullName', 'email', 'phone', 'department', 'departmentOther',
  'jobLevel', 'jobLevelOther', 'specificPosition', 'professionalSummary',
  'skills', 'experienceRange', 'experienceDetails', 'education',
  'certifications', 'langNepali', 'langEnglish', 'langHindi', 'declaration', 'submittedAt'
];

const COLUMN_LABELS = {
  id: 'ID', fullName: 'Full Name', email: 'Email Address', phone: 'Phone Number',
  department: 'Department', departmentOther: 'Department (Other)', jobLevel: 'Job Level',
  jobLevelOther: 'Job Level (Other)', specificPosition: 'Specific Position',
  professionalSummary: 'Professional Summary', skills: 'Skills & Expertise',
  experienceRange: 'Total Experience', experienceDetails: 'Experience Details',
  education: 'Education', certifications: 'Certifications', langNepali: 'Nepali Proficiency',
  langEnglish: 'English Proficiency', langHindi: 'Hindi Proficiency', declaration: 'Declaration Agreed',
  submittedAt: 'Submitted At'
};

const EDITABLE_FIELDS = [
  'fullName', 'email', 'phone', 'department', 'departmentOther', 'jobLevel', 'jobLevelOther',
  'specificPosition', 'professionalSummary', 'skills', 'experienceRange', 'experienceDetails',
  'education', 'certifications', 'langNepali', 'langEnglish', 'langHindi', 'declaration'
];

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    console.error('Health check failed:', err.message);
    res.status(503).json({ status: 'error', database: 'unavailable' });
  }
});

// Admin auth
app.post('/api/admin/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });
  if (email.trim().toLowerCase() !== ADMIN_EMAIL.toLowerCase() || password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  const token = createSession(email.trim().toLowerCase());
  res.json({ token, email: ADMIN_EMAIL, expiresInMs: SESSION_TTL_MS });
});

app.post('/api/admin/logout', requireAdmin, (req, res) => {
  sessions.delete(req.adminToken);
  res.json({ success: true });
});

app.get('/api/admin/me', requireAdmin, (req, res) => res.json({ email: req.adminEmail }));

// Submissions
app.post('/api/submissions', async (req, res) => {
  try {
    const b = req.body || {};
    if (!b.fullName || !b.email || !b.phone || !b.department || !b.jobLevel ||
        !b.specificPosition || !b.professionalSummary || !b.skills ||
        !b.experienceRange || !b.experienceDetails || !b.education) {
      return res.status(400).json({ error: 'Missing required fields.' });
    }

    const values = [
      b.fullName, b.email, b.phone, b.department, b.departmentOther || null,
      b.jobLevel, b.jobLevelOther || null, b.specificPosition, b.professionalSummary,
      b.skills, b.experienceRange, b.experienceDetails, b.education,
      b.certifications || null, b.langNepali || null, b.langEnglish || null,
      b.langHindi || null, b.declaration || null, new Date().toISOString()
    ];

    const result = await pool.query(`
      INSERT INTO submissions
      ("fullName", email, phone, department, "departmentOther", "jobLevel", "jobLevelOther",
       "specificPosition", "professionalSummary", skills, "experienceRange", "experienceDetails",
       education, certifications, "langNepali", "langEnglish", "langHindi", declaration, "submittedAt")
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
      RETURNING id
    `, values);

    res.status(201).json({ id: result.rows[0].id });
  } catch (err) {
    console.error('Submission error:', err);
    res.status(500).json({ error: 'Could not save the application.' });
  }
});

app.get('/api/submissions', requireAdmin, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM submissions ORDER BY id DESC');
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load applications.' });
  }
});

app.get('/api/submissions/:id', requireAdmin, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM submissions WHERE id = $1', [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load application.' });
  }
});

app.put('/api/submissions/:id', requireAdmin, async (req, res) => {
  try {
    const existing = await pool.query('SELECT id FROM submissions WHERE id = $1', [req.params.id]);
    if (!existing.rows[0]) return res.status(404).json({ error: 'Not found' });

    const updates = req.body || {};
    const fields = [];
    const values = [];
    EDITABLE_FIELDS.forEach(field => {
      if (Object.prototype.hasOwnProperty.call(updates, field)) {
        fields.push(`"${field}" = $${values.length + 1}`);
        values.push(updates[field] === '' ? null : updates[field]);
      }
    });
    if (!fields.length) return res.status(400).json({ error: 'No valid fields to update.' });

    values.push(req.params.id);
    await pool.query(`UPDATE submissions SET ${fields.join(', ')} WHERE id = $${values.length}`, values);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not update application.' });
  }
});

app.delete('/api/submissions/:id', requireAdmin, async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM submissions WHERE id = $1', [req.params.id]);
    if (!result.rowCount) return res.status(404).json({ error: 'Not found' });
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not delete application.' });
  }
});

function escapeCsv(val) {
  if (val === null || val === undefined) return '';
  const str = String(val);
  return str.includes(',') || str.includes('"') || str.includes('\n')
    ? '"' + str.replace(/"/g, '""') + '"' : str;
}

function escapeHtml(val) {
  if (val === null || val === undefined) return '';
  return String(val).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
}

async function getAllRows() {
  const result = await pool.query('SELECT * FROM submissions ORDER BY id ASC');
  return result.rows;
}

app.get('/api/submissions/export/csv', requireAdmin, async (req, res) => {
  try {
    const rows = await getAllRows();
    const header = COLUMNS.map(c => COLUMN_LABELS[c]).join(',');
    const lines = rows.map(row => COLUMNS.map(col => escapeCsv(row[col])).join(','));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="job-applications.csv"');
    res.send('\uFEFF' + [header, ...lines].join('\n'));
  } catch (err) {
    console.error(err); res.status(500).json({ error: 'Could not export CSV.' });
  }
});

app.get('/api/submissions/export/excel', requireAdmin, async (req, res) => {
  try {
    const rows = await getAllRows();
    const headerRow = COLUMNS.map(c => `<th>${escapeHtml(COLUMN_LABELS[c])}</th>`).join('');
    const bodyRows = rows.map(row => '<tr>' + COLUMNS.map(col => `<td>${escapeHtml(row[col])}</td>`).join('') + '</tr>').join('');
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><style>td,th{border:1px solid #ccc;padding:4px 8px;font-family:Calibri,sans-serif;font-size:11pt;mso-number-format:"\\@"}th{background:#0b6e6e;color:#fff;font-weight:bold}</style></head><body><table><thead><tr>${headerRow}</tr></thead><tbody>${bodyRows}</tbody></table></body></html>`;
    res.setHeader('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="job-applications.xls"');
    res.send(html);
  } catch (err) {
    console.error(err); res.status(500).json({ error: 'Could not export Excel.' });
  }
});

function submissionToPdfFields(row) {
  return COLUMNS.filter(c => c !== 'id').map(col => ({ label: COLUMN_LABELS[col], value: row[col] }));
}

app.get('/api/submissions/export/pdf', requireAdmin, async (req, res) => {
  try {
    const rows = await getAllRows();
    const fields = [];
    rows.forEach((row, idx) => {
      fields.push({ label: 'Application #', value: `${row.id} - ${row.fullName}` });
      fields.push(...submissionToPdfFields(row));
      if (idx < rows.length - 1) fields.push({ divider: true });
    });
    if (!rows.length) fields.push({ label: 'Note', value: 'No submissions yet.' });
    const pdfBuffer = buildPdf('Job Applications - Full Report (Mahavir Shree International)', fields);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="job-applications.pdf"');
    res.send(pdfBuffer);
  } catch (err) {
    console.error(err); res.status(500).json({ error: 'Could not export PDF.' });
  }
});

app.get('/api/submissions/:id/pdf', requireAdmin, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM submissions WHERE id = $1', [req.params.id]);
    const row = result.rows[0];
    if (!row) return res.status(404).json({ error: 'Not found' });
    const pdfBuffer = buildPdf(`Job Application - ${row.fullName}`, submissionToPdfFields(row));
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="application-${row.id}-${String(row.fullName).replace(/[^a-z0-9]/gi, '_')}.pdf"`);
    res.send(pdfBuffer);
  } catch (err) {
    console.error(err); res.status(500).json({ error: 'Could not export PDF.' });
  }
});

async function start() {
  try {
    await initDb();
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server running on port ${PORT}`);
      console.log(`Admin panel: /admin.html`);
      console.log(`Database: PostgreSQL`);
    });
  } catch (err) {
    console.error('Database initialization failed:', err);
    process.exit(1);
  }
}

process.on('SIGTERM', async () => {
  await pool.end().catch(() => {});
  process.exit(0);
});
process.on('SIGINT', async () => {
  await pool.end().catch(() => {});
  process.exit(0);
});

start();
