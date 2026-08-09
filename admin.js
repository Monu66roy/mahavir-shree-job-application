const API_BASE = '/api';
const TOKEN_KEY = 'msi_admin_token';

const loginCard = document.getElementById('loginCard');
const dashboard = document.getElementById('dashboard');
const loginForm = document.getElementById('loginForm');
const loginStatus = document.getElementById('loginStatus');
const loggedInAs = document.getElementById('loggedInAs');

let allRecords = [];

function getToken() {
  return sessionStorage.getItem(TOKEN_KEY);
}
function setToken(token) {
  sessionStorage.setItem(TOKEN_KEY, token);
}
function clearToken() {
  sessionStorage.removeItem(TOKEN_KEY);
}

function authHeaders(extra) {
  return Object.assign({ 'Authorization': 'Bearer ' + getToken() }, extra || {});
}

// ---------------- LOGIN ----------------
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('adminEmail').value.trim();
  const password = document.getElementById('adminPassword').value;

  loginStatus.textContent = 'Signing in...';
  loginStatus.className = 'status';

  try {
    const res = await fetch(`${API_BASE}/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || 'Login failed');

    setToken(body.token);
    loggedInAs.textContent = `Signed in as ${body.email}`;
    loginStatus.textContent = '';
    showDashboard();
  } catch (err) {
    loginStatus.textContent = err.message;
    loginStatus.className = 'status error';
  }
});

document.getElementById('logoutBtn').addEventListener('click', async () => {
  try {
    await fetch(`${API_BASE}/admin/logout`, { method: 'POST', headers: authHeaders() });
  } catch (e) { /* ignore */ }
  clearToken();
  location.reload();
});

async function showDashboard() {
  loginCard.style.display = 'none';
  dashboard.style.display = 'block';
  await loadRecords();
}

async function tryResumeSession() {
  if (!getToken()) return;
  try {
    const res = await fetch(`${API_BASE}/admin/me`, { headers: authHeaders() });
    if (!res.ok) throw new Error();
    const body = await res.json();
    loggedInAs.textContent = `Signed in as ${body.email}`;
    showDashboard();
  } catch (e) {
    clearToken();
  }
}
tryResumeSession();

// ---------------- LOAD + RENDER RECORDS ----------------
async function loadRecords() {
  try {
    const res = await fetch(`${API_BASE}/submissions`, { headers: authHeaders() });
    if (res.status === 401) { clearToken(); location.reload(); return; }
    allRecords = await res.json();
    renderTable(allRecords);
    renderStats(allRecords);
  } catch (err) {
    console.error(err);
  }
}

function renderStats(records) {
  document.getElementById('statTotal').textContent = records.length;
  const todayStr = new Date().toDateString();
  const today = records.filter(r => new Date(r.submittedAt).toDateString() === todayStr).length;
  document.getElementById('statToday').textContent = today;
  const depts = new Set(records.map(r => r.department === 'Other' ? r.departmentOther : r.department));
  document.getElementById('statDepts').textContent = depts.size;
}

function fmtDate(iso) {
  const d = new Date(iso);
  return isNaN(d) ? iso : d.toLocaleString();
}

function renderTable(records) {
  const tbody = document.getElementById('recordsBody');
  const emptyState = document.getElementById('emptyState');
  document.getElementById('recordCount').textContent = records.length;

  if (records.length === 0) {
    tbody.innerHTML = '';
    emptyState.style.display = 'block';
    return;
  }
  emptyState.style.display = 'none';

  tbody.innerHTML = records.map(r => `
    <tr>
      <td>${escapeHtml(r.fullName)}</td>
      <td>${escapeHtml(r.email)}</td>
      <td>${escapeHtml(r.phone)}</td>
      <td>${escapeHtml(r.department === 'Other' ? r.departmentOther : r.department)}</td>
      <td>${escapeHtml(r.jobLevel === 'Other' ? r.jobLevelOther : r.jobLevel)}</td>
      <td>${escapeHtml(r.specificPosition)}</td>
      <td>${escapeHtml(r.experienceRange)}</td>
      <td>${fmtDate(r.submittedAt)}</td>
      <td>
        <div class="row-actions">
          <button class="btn-view" data-action="view" data-id="${r.id}">View</button>
          <button class="btn-edit" data-action="edit" data-id="${r.id}">Edit</button>
          <button class="btn-rowpdf" data-action="pdf" data-id="${r.id}">PDF</button>
          <button class="btn-delete" data-action="delete" data-id="${r.id}">Delete</button>
        </div>
      </td>
    </tr>
  `).join('');
}

function escapeHtml(val) {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

document.getElementById('recordsBody').addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const id = btn.dataset.id;
  const action = btn.dataset.action;
  const record = allRecords.find(r => String(r.id) === String(id));
  if (!record) return;

  if (action === 'view') openViewModal(record);
  if (action === 'edit') openEditModal(record);
  if (action === 'pdf') downloadBlob(`${API_BASE}/submissions/${id}/pdf`, `application-${id}.pdf`);
  if (action === 'delete') {
    if (confirm(`Delete the application from "${record.fullName}"? This cannot be undone.`)) {
      const res = await fetch(`${API_BASE}/submissions/${id}`, { method: 'DELETE', headers: authHeaders() });
      if (res.ok) loadRecords();
      else alert('Could not delete this record.');
    }
  }
});

// ---------------- SEARCH ----------------
document.getElementById('searchInput').addEventListener('input', (e) => {
  const q = e.target.value.trim().toLowerCase();
  if (!q) { renderTable(allRecords); return; }
  const filtered = allRecords.filter(r =>
    [r.fullName, r.email, r.department, r.departmentOther, r.jobLevel, r.specificPosition]
      .filter(Boolean)
      .some(v => String(v).toLowerCase().includes(q))
  );
  renderTable(filtered);
});

document.getElementById('refreshBtn').addEventListener('click', loadRecords);

// ---------------- VIEW MODAL ----------------
const FIELD_LABELS = {
  fullName: 'Full Name', email: 'Email Address', phone: 'Phone Number',
  department: 'Department', departmentOther: 'Department (Other)',
  jobLevel: 'Job Level', jobLevelOther: 'Job Level (Other)',
  specificPosition: 'Specific Position', professionalSummary: 'Professional Summary',
  skills: 'Skills & Expertise', experienceRange: 'Total Experience',
  experienceDetails: 'Experience Details', education: 'Education',
  certifications: 'Certifications', langNepali: 'Nepali Proficiency',
  langEnglish: 'English Proficiency', langHindi: 'Hindi Proficiency',
  declaration: 'Declaration Agreed', submittedAt: 'Submitted At'
};

let currentViewId = null;

function openViewModal(record) {
  currentViewId = record.id;
  const body = document.getElementById('viewModalBody');
  body.innerHTML = Object.keys(FIELD_LABELS).map(key => {
    let val = record[key];
    if (key === 'submittedAt') val = fmtDate(val);
    if (!val) return '';
    return `<div class="detail-row"><div class="d-label">${FIELD_LABELS[key]}</div><div class="d-value">${escapeHtml(val)}</div></div>`;
  }).join('');
  document.getElementById('viewModal').style.display = 'flex';
}

document.getElementById('closeViewModal').addEventListener('click', closeViewModal);
document.getElementById('closeViewModal2').addEventListener('click', closeViewModal);
function closeViewModal() { document.getElementById('viewModal').style.display = 'none'; }

document.getElementById('viewModalPdfBtn').addEventListener('click', () => {
  if (currentViewId) downloadBlob(`${API_BASE}/submissions/${currentViewId}/pdf`, `application-${currentViewId}.pdf`);
});

// ---------------- EDIT MODAL ----------------
const EDIT_FIELDS = [
  { key: 'fullName', label: 'Full Name', type: 'text' },
  { key: 'email', label: 'Email Address', type: 'text' },
  { key: 'phone', label: 'Phone Number', type: 'text' },
  { key: 'department', label: 'Department', type: 'text' },
  { key: 'departmentOther', label: 'Department (Other)', type: 'text' },
  { key: 'jobLevel', label: 'Job Level', type: 'text' },
  { key: 'jobLevelOther', label: 'Job Level (Other)', type: 'text' },
  { key: 'specificPosition', label: 'Specific Position', type: 'text' },
  { key: 'professionalSummary', label: 'Professional Summary', type: 'textarea' },
  { key: 'skills', label: 'Skills & Expertise', type: 'textarea' },
  { key: 'experienceRange', label: 'Total Experience', type: 'text' },
  { key: 'experienceDetails', label: 'Experience Details', type: 'textarea' },
  { key: 'education', label: 'Education', type: 'textarea' },
  { key: 'certifications', label: 'Certifications', type: 'textarea' },
  { key: 'langNepali', label: 'Nepali Proficiency', type: 'text' },
  { key: 'langEnglish', label: 'English Proficiency', type: 'text' },
  { key: 'langHindi', label: 'Hindi Proficiency', type: 'text' },
];

let currentEditId = null;

function openEditModal(record) {
  currentEditId = record.id;
  const body = document.getElementById('editModalBody');
  body.innerHTML = EDIT_FIELDS.map(f => {
    const val = escapeHtml(record[f.key] || '');
    if (f.type === 'textarea') {
      return `<div class="edit-field"><label>${f.label}</label><textarea data-field="${f.key}">${val}</textarea></div>`;
    }
    return `<div class="edit-field"><label>${f.label}</label><input type="text" data-field="${f.key}" value="${val}" /></div>`;
  }).join('');
  document.getElementById('editModal').style.display = 'flex';
}

document.getElementById('closeEditModal').addEventListener('click', closeEditModal);
document.getElementById('cancelEditBtn').addEventListener('click', closeEditModal);
function closeEditModal() { document.getElementById('editModal').style.display = 'none'; }

document.getElementById('saveEditBtn').addEventListener('click', async () => {
  const inputs = document.querySelectorAll('#editModalBody [data-field]');
  const updates = {};
  inputs.forEach(el => { updates[el.dataset.field] = el.value; });

  try {
    const res = await fetch(`${API_BASE}/submissions/${currentEditId}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates)
    });
    if (!res.ok) throw new Error('Save failed');
    closeEditModal();
    loadRecords();
  } catch (err) {
    alert('Could not save changes.');
  }
});

// ---------------- EXPORTS ----------------
async function downloadBlob(url, filename) {
  try {
    const res = await fetch(url, { headers: authHeaders() });
    if (!res.ok) throw new Error('Export failed');
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objUrl);
  } catch (err) {
    alert('Could not download the export.');
  }
}

document.getElementById('downloadCsvBtn').addEventListener('click', () =>
  downloadBlob(`${API_BASE}/submissions/export/csv`, 'job-applications.csv'));

document.getElementById('downloadXlsxBtn').addEventListener('click', () =>
  downloadBlob(`${API_BASE}/submissions/export/excel`, 'job-applications.xls'));

document.getElementById('downloadPdfBtn').addEventListener('click', () =>
  downloadBlob(`${API_BASE}/submissions/export/pdf`, 'job-applications.pdf'));
