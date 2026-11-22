/* =====================================================================
   SETTINGS PAGE — updates account profile details, validates unique email and
   username values, changes the password after checking the current password,
   and permanently deletes the account together with its contact records.
   ===================================================================== */

const profileForm = $('#profileForm');
const passwordForm = $('#passwordForm');
const deleteAccountBtn = $('#deleteAccountBtn');

/* ---------------------------------------------------------------------
   1. POPULATE INITIAL PROFILE VALUES
   --------------------------------------------------------------------- */

if (profileForm) {
  if (profileForm.fullName) profileForm.fullName.value = user.fullName || '';
  if (profileForm.username) profileForm.username.value = user.username || '';
  if (profileForm.email) profileForm.email.value = user.email || '';
  if (profileForm.avatar) profileForm.avatar.value = user.avatar || '';
}

/* ---------------------------------------------------------------------
   2. PROFILE UPDATE & UNIQUENESS CHECK
   --------------------------------------------------------------------- */

profileForm?.addEventListener('submit', async (e) => {
  e.preventDefault();

  const formData = new FormData(profileForm);
  const fullName = String(formData.get('fullName') || '').trim();
  const username = String(formData.get('username') || '').trim();
  const email = String(formData.get('email') || '').trim().toLowerCase();
  const avatar = String(formData.get('avatar') || '').trim();

  if (!fullName) {
    return toast('Full name cannot be empty.', true);
  }

  if (!username || username.length < 3) {
    return toast('Username must be at least 3 characters.', true);
  }

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return toast('Enter a valid email address.', true);
  }

  if (avatar && !/^https?:\/\//i.test(avatar)) {
    return toast('Avatar URL must start with http:// or https://.', true);
  }

  const users = [...(Store.users() || [])];
  const duplicate = users.some(
    (u) =>
      u.id !== user.id &&
      (String(u.email || '').toLowerCase() === email ||
        String(u.username || '').toLowerCase() === username.toLowerCase())
  );

  if (duplicate) {
    return toast('Email or username is already in use.', true);
  }

  const index = users.findIndex((u) => u.id === user.id);
  if (index === -1) {
    return toast('Account record could not be found.', true);
  }

  users[index] = {
    ...users[index],
    fullName,
    username,
    email,
    avatar,
    updatedAt: new Date().toISOString(),
  };

  await Store.saveUsers(users);

  const sideUserEl = $('#sideUser');
  const topUserEl = $('#topUser');
  if (sideUserEl) sideUserEl.textContent = fullName;
  if (topUserEl) topUserEl.textContent = fullName;

  toast('Profile updated.');
});

/* ---------------------------------------------------------------------
   3. PASSWORD CHANGE FLOW
   --------------------------------------------------------------------- */

passwordForm?.addEventListener('submit', async (e) => {
  e.preventDefault();

  const formData = new FormData(passwordForm);
  const currentPassword = String(formData.get('currentPassword') || '');
  const newPassword = String(formData.get('newPassword') || '');
  const confirmPassword = String(formData.get('confirmPassword') || '');

  const users = [...(Store.users() || [])];
  const index = users.findIndex((u) => u.id === user.id);
  if (index === -1) {
    return toast('Account record could not be found.', true);
  }

  if (users[index].password !== currentPassword) {
    return toast('Current password is incorrect.', true);
  }

  if (newPassword.length < 8) {
    return toast('New password must be at least 8 characters.', true);
  }

  if (newPassword !== confirmPassword) {
    return toast('Passwords do not match.', true);
  }

  users[index] = {
    ...users[index],
    password: newPassword,
    updatedAt: new Date().toISOString(),
  };

  await Store.saveUsers(users);
  passwordForm.reset();
  toast('Password changed.');
});

/* ---------------------------------------------------------------------
   4. PERMANENT ACCOUNT & CONTACT DELETION
   --------------------------------------------------------------------- */

deleteAccountBtn?.addEventListener('click', async () => {
  const confirmed = confirm(
    'Delete your account and all of its contacts? This cannot be undone.'
  );
  if (!confirmed) return;

  const remainingUsers = (Store.users() || []).filter((u) => u.id !== user.id);
  const remainingContacts = (Store.contacts() || []).filter((c) => c.userId !== user.id);

  await Store.saveUsers(remainingUsers);
  await Store.saveContacts(remainingContacts);
  await Store.clearSession();

  location.href = 'index.html';
});