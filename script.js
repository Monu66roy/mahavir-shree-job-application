const form = document.getElementById('jobForm');
const steps = Array.from(document.querySelectorAll('.form-step'));
const backBtn = document.getElementById('backBtn');
const nextBtn = document.getElementById('nextBtn');
const submitBtn = document.getElementById('submitBtn');
const statusMsg = document.getElementById('statusMsg');
const progressBar = document.getElementById('progressBar');
const confirmScreen = document.getElementById('confirmScreen');
const restartBtn = document.getElementById('restartBtn');

const API_BASE = '/api';
let currentStep = 0;
const totalSteps = steps.length;

// ---------- "Other" reveal fields ----------
const deptOtherField = document.getElementById('deptOtherField');
document.querySelectorAll('input[name="department"]').forEach(r => r.addEventListener('change', () => {
  deptOtherField.style.display = document.getElementById('deptOther').checked ? 'block' : 'none';
  clearFieldError(document.getElementById('deptList') ? r.closest('.field') : null);
}));

const levelOtherField = document.getElementById('levelOtherField');
document.querySelectorAll('input[name="jobLevel"]').forEach(r => r.addEventListener('change', () => {
  levelOtherField.style.display = document.getElementById('levelOther').checked ? 'block' : 'none';
}));

// ---------- Step rendering ----------
function showStep(index) {
  steps.forEach((s, i) => { s.hidden = i !== index; });
  backBtn.hidden = index === 0;
  const isLast = index === totalSteps - 1;
  nextBtn.hidden = isLast;
  submitBtn.hidden = !isLast;
  progressBar.style.width = `${((index) / (totalSteps - 1)) * 100}%`;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function clearFieldError(fieldEl) {
  if (!fieldEl) return;
  const input = fieldEl.querySelector('input, textarea');
  if (input) input.classList.remove('field-error');
  const err = fieldEl.querySelector('.error-msg');
  if (err) err.classList.remove('show');
}

function markFieldError(fieldEl) {
  const input = fieldEl.querySelector('input[type="text"], input[type="email"], input[type="tel"], textarea');
  if (input) input.classList.add('field-error');
  const err = fieldEl.querySelector('.error-msg');
  if (err) err.classList.add('show');
}

function isEmailValid(v) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

// Validate the fields visible within a given step. Returns true if valid.
function validateStep(index) {
  const stepEl = steps[index];
  let valid = true;
  let firstInvalidEl = null;

  stepEl.querySelectorAll('.field').forEach(fieldEl => {
    if (fieldEl.offsetParent === null && fieldEl.id !== 'deptOtherField' && fieldEl.id !== 'levelOtherField') {
      // still validate hidden-but-required combos below explicitly
    }
    clearFieldError(fieldEl);
  });

  // Step 0: name, email, phone
  if (index === 0) {
    ['fullName', 'phone'].forEach(id => {
      const el = document.getElementById(id);
      if (!el.value.trim()) {
        markFieldError(el.closest('.field'));
        valid = false;
        firstInvalidEl = firstInvalidEl || el;
      }
    });
    const emailEl = document.getElementById('email');
    if (!emailEl.value.trim() || !isEmailValid(emailEl.value.trim())) {
      markFieldError(emailEl.closest('.field'));
      valid = false;
      firstInvalidEl = firstInvalidEl || emailEl;
    }
  }

  // Step 1: department, (departmentOther if Other), jobLevel, (jobLevelOther if Other), specificPosition
  if (index === 1) {
    const dept = document.querySelector('input[name="department"]:checked');
    if (!dept) {
      markFieldError(document.querySelector('input[name="department"]').closest('.field'));
      valid = false;
    } else if (dept.id === 'deptOther') {
      const el = document.getElementById('departmentOther');
      if (!el.value.trim()) {
        markFieldError(el.closest('.field'));
        valid = false;
        firstInvalidEl = firstInvalidEl || el;
      }
    }

    const level = document.querySelector('input[name="jobLevel"]:checked');
    if (!level) {
      markFieldError(document.querySelector('input[name="jobLevel"]').closest('.field'));
      valid = false;
    } else if (level.id === 'levelOther') {
      const el = document.getElementById('jobLevelOther');
      if (!el.value.trim()) {
        markFieldError(el.closest('.field'));
        valid = false;
        firstInvalidEl = firstInvalidEl || el;
      }
    }

    const pos = document.getElementById('specificPosition');
    if (!pos.value.trim()) {
      markFieldError(pos.closest('.field'));
      valid = false;
      firstInvalidEl = firstInvalidEl || pos;
    }
  }

  // Step 2: professionalSummary, skills
  if (index === 2) {
    ['professionalSummary', 'skills'].forEach(id => {
      const el = document.getElementById(id);
      if (!el.value.trim()) {
        markFieldError(el.closest('.field'));
        valid = false;
        firstInvalidEl = firstInvalidEl || el;
      }
    });
  }

  // Step 3: experienceRange, experienceDetails
  if (index === 3) {
    if (!document.querySelector('input[name="experienceRange"]:checked')) {
      markFieldError(document.querySelector('input[name="experienceRange"]').closest('.field'));
      valid = false;
    }
    const el = document.getElementById('experienceDetails');
    if (!el.value.trim()) {
      markFieldError(el.closest('.field'));
      valid = false;
      firstInvalidEl = firstInvalidEl || el;
    }
  }

  // Step 4: education
  if (index === 4) {
    const el = document.getElementById('education');
    if (!el.value.trim()) {
      markFieldError(el.closest('.field'));
      valid = false;
      firstInvalidEl = firstInvalidEl || el;
    }
  }

  // Step 5: language ratings required
  if (index === 5) {
    const langOk = ['langNepali', 'langEnglish', 'langHindi'].every(
      name => document.querySelector(`input[name="${name}"]:checked`)
    );
    const langErr = document.getElementById('langError');
    if (!langOk) {
      langErr.classList.add('show');
      valid = false;
    } else {
      langErr.classList.remove('show');
    }
  }

  // Step 6: declaration
  if (index === 6) {
    const box = document.getElementById('declaration');
    const err = document.getElementById('declarationError');
    if (!box.checked) {
      err.classList.add('show');
      valid = false;
    } else {
      err.classList.remove('show');
    }
  }

  if (firstInvalidEl) {
    firstInvalidEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  return valid;
}

nextBtn.addEventListener('click', () => {
  if (!validateStep(currentStep)) return;
  if (currentStep < totalSteps - 1) {
    currentStep++;
    showStep(currentStep);
  }
});

backBtn.addEventListener('click', () => {
  if (currentStep > 0) {
    currentStep--;
    showStep(currentStep);
  }
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!validateStep(currentStep)) return;

  const formData = new FormData(form);
  const data = Object.fromEntries(formData.entries());
  data.declaration = document.getElementById('declaration').checked ? 'Yes' : 'No';

  submitBtn.disabled = true;
  setStatus('Submitting...', '');

  try {
    const res = await fetch(`${API_BASE}/submissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Server error');
    }

    form.hidden = true;
    document.querySelector('.form-header').style.display = 'none';
    document.querySelector('.progress-wrap').style.display = 'none';
    confirmScreen.hidden = false;
    setStatus('', '');
  } catch (err) {
    console.error(err);
    setStatus('Could not submit. Please check with the form owner.', 'error');
  } finally {
    submitBtn.disabled = false;
  }
});

restartBtn.addEventListener('click', () => {
  form.reset();
  form.hidden = false;
  document.querySelector('.form-header').style.display = '';
  document.querySelector('.progress-wrap').style.display = '';
  confirmScreen.hidden = true;
  deptOtherField.style.display = 'none';
  levelOtherField.style.display = 'none';
  document.querySelectorAll('.error-msg.show').forEach(e => e.classList.remove('show'));
  document.querySelectorAll('.field-error').forEach(e => e.classList.remove('field-error'));
  currentStep = 0;
  showStep(currentStep);
});

function setStatus(msg, type) {
  statusMsg.textContent = msg;
  statusMsg.className = 'status' + (type ? ' ' + type : '');
}

showStep(currentStep);
