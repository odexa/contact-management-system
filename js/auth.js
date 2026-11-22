/* =====================================================================
   AUTHENTICATION MODULE — behavior for login, registration and recovery.
   message(): display inline form feedback; password toggles: reveal/hide.
   Login: validate credentials, create a session and navigate to dashboard.
   Registration: validate fields, password strength and duplicate accounts.
   Recovery: verify an email locally, then update the local password.
   No email is sent: this is a local browser demonstration only.
   ===================================================================== */

const page = document.body.dataset.page;
const $ = (selector, root = document) => root.querySelector(selector);

function message(text, isError = false) {
  const el = $('#formMessage');
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('error', Boolean(isError));
}

function getPasswordStrengthLabel(password) {
  if (!password) return '';
  const checks = [
    password.length >= 8,
    /[A-Z]/.test(password),
    /[a-z]/.test(password),
    /[0-9]/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ];
  const score = checks.filter(Boolean).length;
  const labels = ['Very weak', 'Weak', 'Fair', 'Good', 'Strong'];
  return labels[Math.max(0, Math.min(labels.length - 1, score - 1))];
}

/* ---------------------------------------------------------------------
   1. PASSWORD SHOW / HIDE TOGGLES & SESSION REDIRECT
   --------------------------------------------------------------------- */

document.querySelectorAll('.toggle-password').forEach((btn) => {
  btn.addEventListener('click', () => {
    const input = btn.parentElement?.querySelector('input');
    if (!input) return;
    const isHidden = input.type === 'password';
    input.type = isHidden ? 'text' : 'password';
    btn.textContent = isHidden ? 'Hide' : 'Show';
  });
});

(async () => {
  await Store.ready();
  if (Store.currentUser() && (page === 'login' || page === 'register')) {
    location.replace('dashboard.html');
  }
})();

/* ---------------------------------------------------------------------
   2. LOGIN FLOW
   --------------------------------------------------------------------- */

if (page === 'login') {
  $('#loginForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await Store.ready();

    const formData = new FormData(e.currentTarget);
    const identity = String(formData.get('identity') || '').trim().toLowerCase();
    const password = String(formData.get('password') || '');
    const remember = formData.get('remember') === 'on';

    if (!identity || !password) {
      return message('Enter your email/username and password.', true);
    }

    const users = Store.users() || [];
    const user = users.find(
      (u) =>
        String(u.email || '').toLowerCase() === identity ||
        String(u.username || '').toLowerCase() === identity
    );

    if (!user || user.password !== password) {
      return message('Incorrect email/username or password.', true);
    }

    await Store.setSession(user.id, remember);
    message('Signed in. Redirecting…', false);
    location.href = 'dashboard.html';
  });
}

/* ---------------------------------------------------------------------
   3. REGISTRATION FLOW
   --------------------------------------------------------------------- */

if (page === 'register') {
  const passInput = $('#registerForm [name="password"]');
  const strengthEl = $('#strengthText');

  passInput?.addEventListener('input', () => {
    if (strengthEl) {
      strengthEl.textContent = getPasswordStrengthLabel(passInput.value);
    }
  });

  $('#registerForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await Store.ready();

    const formData = new FormData(e.currentTarget);
    const fullName = String(formData.get('fullName') || '').trim();
    const email = String(formData.get('email') || '').trim().toLowerCase();
    const username = String(formData.get('username') || '').trim();
    const password = String(formData.get('password') || '');
    const confirmPassword = String(formData.get('confirmPassword') || '');

    if (!fullName) {
      return message('Please enter your full name.', true);
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return message('Please enter a valid email address.', true);
    }

    if (!username || username.length < 3) {
      return message('Username must be at least 3 characters.', true);
    }

    if (password.length < 8) {
      return message('Password must be at least 8 characters.', true);
    }

    if (password !== confirmPassword) {
      return message('Passwords do not match.', true);
    }

    const users = [...(Store.users() || [])];
    const duplicate = users.some(
      (u) =>
        String(u.email || '').toLowerCase() === email ||
        String(u.username || '').toLowerCase() === username.toLowerCase()
    );

    if (duplicate) {
      return message('That email or username is already registered.', true);
    }

    users.push({
      id: Store.uid(),
      fullName,
      email,
      username,
      password,
      avatar: '',
      createdAt: new Date().toISOString(),
    });

    await Store.saveUsers(users);
    message('Account created. Redirecting to sign in…', false);
    setTimeout(() => {
      location.href = 'index.html';
    }, 900);
  });
}

/* ---------------------------------------------------------------------
   4. LOCAL PASSWORD RECOVERY FLOW
   --------------------------------------------------------------------- */

if (page === 'forgot') {
  let recoveryUser = null;
  const forgotForm = $('#forgotForm');
  const resetForm = $('#resetForm');

  forgotForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await Store.ready();

    const email = String(new FormData(e.currentTarget).get('email') || '').trim().toLowerCase();
    const users = Store.users() || [];
    recoveryUser = users.find((u) => String(u.email || '').toLowerCase() === email) || null;

    if (!recoveryUser) {
      return message('No account was found with that email.', true);
    }

    if (forgotForm) forgotForm.hidden = true;
    if (resetForm) resetForm.hidden = false;
    message('Account verified locally. Choose a new password.', false);
  });

  resetForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await Store.ready();

    if (!recoveryUser) {
      return message('Verify your email address first.', true);
    }

    const formData = new FormData(e.currentTarget);
    const password = String(formData.get('password') || '');
    const confirmPassword = String(formData.get('confirmPassword') || '');

    if (password.length < 8) {
      return message('Use at least 8 characters.', true);
    }

    if (password !== confirmPassword) {
      return message('Passwords do not match.', true);
    }

    const users = [...(Store.users() || [])];
    const index = users.findIndex((u) => u.id === recoveryUser.id);
    if (index === -1) {
      return message('Account record could not be updated.', true);
    }

    users[index] = {
      ...users[index],
      password,
      updatedAt: new Date().toISOString(),
    };

    await Store.saveUsers(users);
    message('Password updated. You can now sign in.', false);
    resetForm.hidden = true;
    setTimeout(() => {
      location.href = 'index.html';
    }, 1200);
  });
}