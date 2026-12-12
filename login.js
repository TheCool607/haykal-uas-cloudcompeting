'use strict';

const form = document.getElementById('auth-form');
const usernameInput = document.getElementById('username');
const passwordInput = document.getElementById('password');
const confirmPasswordInput = document.getElementById('confirm-password');
const confirmPasswordField = document.getElementById('confirm-password-field');
const errorMessage = document.getElementById('auth-error');
const submitButton = document.getElementById('auth-submit');
const submitLabel = document.getElementById('auth-submit-label');
const authTitle = document.getElementById('auth-title');
const authDescription = document.getElementById('auth-description');

let mode = 'login';

function setMode(nextMode) {
  mode = nextMode;
  const isRegister = mode === 'register';
  document.querySelectorAll('[data-auth-mode]').forEach((button) => {
    const active = button.dataset.authMode === mode;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  confirmPasswordField.hidden = !isRegister;
  confirmPasswordInput.required = isRegister;
  passwordInput.minLength = isRegister ? 8 : 1;
  passwordInput.autocomplete = isRegister ? 'new-password' : 'current-password';
  authTitle.innerHTML = isRegister ? 'Mulai dari<br>ruang yang rapi.' : 'Simpan, kelola,<br>dan temukan.';
  authDescription.textContent = isRegister
    ? 'Buat akun untuk mulai menggunakan penyimpanan dokumen institusi.'
    : 'Masuk untuk melanjutkan ke penyimpanan dokumen institusi.';
  submitLabel.textContent = isRegister ? 'Buat akun dan masuk' : 'Masuk ke penyimpanan';
  errorMessage.hidden = true;
  passwordInput.value = '';
  confirmPasswordInput.value = '';
  passwordInput.focus();
}

document.querySelectorAll('[data-auth-mode]').forEach((button) => {
  button.addEventListener('click', () => setMode(button.dataset.authMode));
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  errorMessage.hidden = true;
  if (!form.reportValidity()) return;

  const password = passwordInput.value;
  if (mode === 'register' && password !== confirmPasswordInput.value) {
    errorMessage.textContent = 'Kata sandi yang dimasukkan belum sama.';
    errorMessage.hidden = false;
    confirmPasswordInput.focus();
    return;
  }

  submitButton.disabled = true;
  submitLabel.textContent = mode === 'register' ? 'Membuat akun...' : 'Memeriksa akun...';
  try {
    const response = await fetch(`/api/auth/${mode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: usernameInput.value.trim(), password })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Permintaan gagal diproses.');
    window.location.assign('/');
  } catch (error) {
    errorMessage.textContent = error.message || 'Tidak dapat terhubung ke server.';
    errorMessage.hidden = false;
  } finally {
    submitButton.disabled = false;
    submitLabel.textContent = mode === 'register' ? 'Buat akun dan masuk' : 'Masuk ke penyimpanan';
  }
});
