/* =====================================================================
   SETTINGS PAGE — updates account profile details (including uploaded
   avatar files or image URLs), validates unique email and username
   values, changes the password after checking the current password, and
   permanently deletes the account together with its contact records.
   ===================================================================== */

const MAX_AVATAR_BYTES = 1.5 * 1024 * 1024; // 1.5 MB
const VALID_AVATAR_RE =
  /^(https?:\/\/[^\s]+|data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+)$/i;

function isValidAvatarValue(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return true;
  return VALID_AVATAR_RE.test(trimmed);
}

function getUserInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return parts.length === 1
    ? parts[0][0].toUpperCase()
    : `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function renderAvatarPreview(el, value, fallbackName = '') {
  if (!el) return;
  const trimmed = String(value || '').trim();
  if (trimmed && isValidAvatarValue(trimmed)) {
    el.innerHTML = `<img src="${escapeHtml(trimmed)}" alt="${escapeHtml(fallbackName || 'Avatar')}">`;
  } else {
    el.textContent = getUserInitials(fallbackName);
  }
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

(async () => {
  const activeUser = (typeof appReady !== 'undefined' ? await appReady : null) ||
    (await Store.ready(), Store.currentUser());

  if (!activeUser) return;

  const profileForm = $('#profileForm');
  const passwordForm = $('#passwordForm');
  const deleteAccountBtn = $('#deleteAccountBtn');
  const avatarFileInput = $('#avatarFile');
  const avatarPreviewEl = $('#avatarPreview');
  const clearAvatarBtn = $('#clearAvatarBtn');

  // Holds a base64 data URL when a file is uploaded, or clears if URL is used
  let uploadedAvatarDataUrl = '';

  /* -------------------------------------------------------------------
     1. POPULATE INITIAL PROFILE VALUES & PREVIEW
     ------------------------------------------------------------------- */

  if (profileForm) {
    if (profileForm.fullName) profileForm.fullName.value = activeUser.fullName || '';
    if (profileForm.username) profileForm.username.value = activeUser.username || '';
    if (profileForm.email) profileForm.email.value = activeUser.email || '';

    const initialAvatar = activeUser.avatar || '';
    if (initialAvatar.startsWith('data:image/')) {
      uploadedAvatarDataUrl = initialAvatar;
      if (profileForm.avatar) profileForm.avatar.value = '';
    } else if (profileForm.avatar) {
      profileForm.avatar.value = initialAvatar;
    }

    renderAvatarPreview(
      avatarPreviewEl,
      uploadedAvatarDataUrl || initialAvatar,
      activeUser.fullName
    );
  }

  /* -------------------------------------------------------------------
     2. AVATAR FILE UPLOAD, URL INPUT & CLEAR HANDLERS
     ------------------------------------------------------------------- */

  avatarFileInput?.addEventListener('change', async () => {
    const file = avatarFileInput.files?.[0];
    if (!file) return;

    if (!/^image\/(png|jpe?g|gif|webp)$/i.test(file.type)) {
      avatarFileInput.value = '';
      toast('Choose a PNG, JPG, GIF, or WEBP image.', true);
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      avatarFileInput.value = '';
      toast('Image must be 1.5 MB or smaller.', true);
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      uploadedAvatarDataUrl = dataUrl;
      if (profileForm?.avatar) profileForm.avatar.value = '';
      const currentName = profileForm?.fullName?.value.trim() || activeUser.fullName;
      renderAvatarPreview(avatarPreviewEl, uploadedAvatarDataUrl, currentName);
      toast('Photo ready to save.');
    } catch (err) {
      console.error(err);
      toast('Could not read the selected image.', true);
    }
  });

  profileForm?.avatar?.addEventListener('input', () => {
    const urlValue = String(profileForm.avatar.value || '').trim();
    if (urlValue) {
      uploadedAvatarDataUrl = '';
      if (avatarFileInput) avatarFileInput.value = '';
    }
    const currentName = profileForm.fullName?.value.trim() || activeUser.fullName;
    renderAvatarPreview(avatarPreviewEl, urlValue || uploadedAvatarDataUrl, currentName);
  });

  profileForm?.fullName?.addEventListener('input', () => {
    const activeAvatar =
      uploadedAvatarDataUrl || String(profileForm.avatar?.value || '').trim();
    if (!activeAvatar) {
      renderAvatarPreview(avatarPreviewEl, '', profileForm.fullName.value);
    }
  });

  clearAvatarBtn?.addEventListener('click', () => {
    uploadedAvatarDataUrl = '';
    if (avatarFileInput) avatarFileInput.value = '';
    if (profileForm?.avatar) profileForm.avatar.value = '';
    const currentName = profileForm?.fullName?.value.trim() || activeUser.fullName;
    renderAvatarPreview(avatarPreviewEl, '', currentName);
  });

  /* -------------------------------------------------------------------
     3. PROFILE UPDATE & UNIQUENESS CHECK
     ------------------------------------------------------------------- */

  profileForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await Store.ready();

    const formData = new FormData(profileForm);
    const fullName = String(formData.get('fullName') || '').trim();
    const username = String(formData.get('username') || '').trim();
    const email = String(formData.get('email') || '').trim().toLowerCase();
    const avatarUrl = String(formData.get('avatar') || '').trim();
    const avatar = uploadedAvatarDataUrl || avatarUrl;

    if (!fullName) {
      return toast('Full name cannot be empty.', true);
    }

    if (!username || username.length < 3) {
      return toast('Username must be at least 3 characters.', true);
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return toast('Enter a valid email address.', true);
    }

    if (!isValidAvatarValue(avatar)) {
      return toast(
        'Avatar must be a valid http(s) URL or an uploaded image (PNG, JPG, GIF, WEBP).',
        true
      );
    }

    const users = [...(Store.users() || [])];
    const duplicate = users.some(
      (u) =>
        u.id !== activeUser.id &&
        (String(u.email || '').toLowerCase() === email ||
          String(u.username || '').toLowerCase() === username.toLowerCase())
    );

    if (duplicate) {
      return toast('Email or username is already in use.', true);
    }

    const index = users.findIndex((u) => u.id === activeUser.id);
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

    const saved = await Store.saveUsers(users);
    if (!saved) return;

    activeUser.fullName = fullName;
    activeUser.username = username;
    activeUser.email = email;
    activeUser.avatar = avatar;

    const sideUserEl = $('#sideUser');
    const topUserEl = $('#topUser');
    if (sideUserEl) sideUserEl.textContent = fullName;
    if (topUserEl) topUserEl.textContent = fullName;

    renderAvatarPreview(avatarPreviewEl, avatar, fullName);
    toast('Profile updated.');
  });

  /* -------------------------------------------------------------------
     4. PASSWORD CHANGE FLOW
     ------------------------------------------------------------------- */

  passwordForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await Store.ready();

    const formData = new FormData(passwordForm);
    const currentPassword = String(formData.get('currentPassword') || '');
    const newPassword = String(formData.get('newPassword') || '');
    const confirmPassword = String(formData.get('confirmPassword') || '');

    const users = [...(Store.users() || [])];
    const index = users.findIndex((u) => u.id === activeUser.id);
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

  /* -------------------------------------------------------------------
     5. PERMANENT ACCOUNT & CONTACT DELETION
     ------------------------------------------------------------------- */

  deleteAccountBtn?.addEventListener('click', async () => {
    const confirmed = confirm(
      'Delete your account and all of its contacts? This cannot be undone.'
    );
    if (!confirmed) return;

    await Store.ready();

    const remainingUsers = (Store.users() || []).filter((u) => u.id !== activeUser.id);
    const remainingContacts = (Store.contacts() || []).filter(
      (c) => c.userId !== activeUser.id
    );

    await Store.saveUsers(remainingUsers);
    await Store.saveContacts(remainingContacts);
    await Store.clearSession();

    location.href = 'index.html';
  });
})();