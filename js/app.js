/* =====================================================================
   SHARED APPLICATION MODULE — loaded on every authenticated page.
   Authentication guard: blocks dashboard pages without a valid session.
   Sidebar/topbar: show account identity and highlight current navigation.
   Logout/mobile menu: end the session or open the responsive sidebar.
   toast/escapeHtml: reusable notifications and safe text rendering.
   contactRow/bindContactActions: render rows and wire CRUD/favorite actions.
   openContactForm: add/edit form; viewContact: full contact details dialog.
   renderEmpty: reusable empty-state message; renderCurrent: page hook.
   ===================================================================== */

const $ = (selector, root = document) => root.querySelector(selector);
let currentSessionUser = null;

const MAX_CONTACT_PHOTO_BYTES = 1.5 * 1024 * 1024; // 1.5 MB
const SAFE_PHOTO_RE =
  /^(https?:\/\/[^\s]+|data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+)$/i;

/* ---------------------------------------------------------------------
   1. HELPERS: ESCAPING, INITIALS, TOASTS & EMPTY STATES
   --------------------------------------------------------------------- */

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

function isSafeImageUrl(url) {
  const trimmed = String(url || '').trim();
  if (!trimmed) return false;
  if (SAFE_PHOTO_RE.test(trimmed)) return true;
  return !/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed);
}

function initials(contact) {
  const first = (contact.firstName || '').trim()[0] || '';
  const last = (contact.lastName || '').trim()[0] || '';
  return `${first}${last}`;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function renderContactAvatarPreview(el, photoValue, firstName = '', lastName = '') {
  if (!el) return;
  const trimmed = String(photoValue || '').trim();
  if (trimmed && SAFE_PHOTO_RE.test(trimmed)) {
    const label = `${firstName} ${lastName}`.trim() || 'Contact photo';
    el.innerHTML = `<img src="${escapeHtml(trimmed)}" alt="${escapeHtml(label)}">`;
  } else {
    el.textContent = initials({ firstName, lastName }).toUpperCase() || '?';
  }
}

function toast(text, isError = false) {
  const root = $('#toastRoot');
  if (!root) return;

  const el = document.createElement('div');
  el.className = isError ? 'toast error' : 'toast';
  el.setAttribute('role', isError ? 'alert' : 'status');
  el.textContent = text;
  root.append(el);

  setTimeout(() => el.remove(), 3000);
}

function renderEmpty(el, title = 'No contacts yet', desc = 'Add a contact to get started.') {
  if (!el) return;
  el.innerHTML = `
    <div class="empty-state">
      <strong>${escapeHtml(title)}</strong>
      ${escapeHtml(desc)}
    </div>
  `;
}

/* ---------------------------------------------------------------------
   2. CONTACT ROW RENDERING & ACTION BINDING
   --------------------------------------------------------------------- */

function contactRow(c) {
  const fullName = `${c.firstName || ''} ${c.lastName || ''}`.trim() || 'Unnamed Contact';
  const subline = c.email || c.phone || 'No contact details';
  const meta = c.company || c.category || '';
  const hasAvatar = isSafeImageUrl(c.profilePicture);

  const avatarHtml = hasAvatar
    ? `<img src="${escapeHtml(c.profilePicture)}" alt="${escapeHtml(fullName)}">`
    : escapeHtml(initials(c).toUpperCase() || '?');

  return `
    <article class="contact-row">
      <div class="avatar">${avatarHtml}</div>
      <div class="contact-main">
        <strong>${escapeHtml(fullName)}</strong>
        <small>${escapeHtml(subline)}</small>
      </div>
      <div class="contact-meta">${escapeHtml(meta)}</div>
      <div class="actions">
        <button
          type="button"
          class="icon-btn ${c.isFavorite ? 'favorite' : ''}"
          title="Toggle favorite"
          aria-label="Toggle favorite for ${escapeHtml(fullName)}"
          data-fav="${escapeHtml(c.id)}"
        >${c.isFavorite ? '★' : '☆'}</button>
        <button
          type="button"
          class="icon-btn"
          title="View contact"
          aria-label="View ${escapeHtml(fullName)}"
          data-view="${escapeHtml(c.id)}"
        >↗</button>
        <button
          type="button"
          class="icon-btn"
          title="Edit contact"
          aria-label="Edit ${escapeHtml(fullName)}"
          data-edit="${escapeHtml(c.id)}"
        >✎</button>
        <button
          type="button"
          class="icon-btn"
          title="Delete contact"
          aria-label="Delete ${escapeHtml(fullName)}"
          data-delete="${escapeHtml(c.id)}"
        >×</button>
      </div>
    </article>
  `;
}

function bindContactActions(root = document) {
  root.querySelectorAll('[data-fav]').forEach((btn) => {
    btn.onclick = async () => {
      await Store.ready();
      const contact = Store.userContacts(currentSessionUser?.id).find(
        (x) => x.id === btn.dataset.fav
      );
      if (!contact) return;

      const updated = {
        ...contact,
        isFavorite: !contact.isFavorite,
        updatedAt: new Date().toISOString(),
      };
      await Store.saveContact(updated);
      await renderCurrent();
    };
  });

  root.querySelectorAll('[data-edit]').forEach((btn) => {
    btn.onclick = () => openContactForm(btn.dataset.edit);
  });

  root.querySelectorAll('[data-view]').forEach((btn) => {
    btn.onclick = () => viewContact(btn.dataset.view);
  });

  root.querySelectorAll('[data-delete]').forEach((btn) => {
    btn.onclick = async () => {
      if (!confirm('Delete this contact?')) return;
      await Store.ready();
      await Store.deleteContact(btn.dataset.delete);
      toast('Contact deleted.');
      await renderCurrent();
    };
  });
}

/* ---------------------------------------------------------------------
   3. ADD / EDIT FORM MODAL & CONTACT DETAILS MODAL
   --------------------------------------------------------------------- */

function attachModalDismiss(modal) {
  const close = () => {
    document.removeEventListener('keydown', onKeyDown);
    modal.remove();
  };

  const onKeyDown = (event) => {
    if (event.key === 'Escape') close();
  };

  modal.querySelectorAll('[data-close]').forEach((btn) => {
    btn.onclick = close;
  });

  modal.addEventListener('click', (event) => {
    if (event.target === modal) close();
  });

  document.addEventListener('keydown', onKeyDown);
  return close;
}

function openContactForm(id = null) {
  const modalRoot = $('#modalRoot');
  if (!modalRoot || !currentSessionUser) return;

  const existing = id
    ? Store.userContacts(currentSessionUser.id).find((x) => x.id === id)
    : null;
  if (id && !existing) {
    toast('Contact could not be found.', true);
    return;
  }

  const c = existing || {};
  const cats = Store.categories();
  const selectedCategory =
    c.category || (cats.includes('Others') ? 'Others' : cats[0] || 'Others');

  const initialPhoto = String(c.profilePicture || '').trim();
  let uploadedPhotoDataUrl = initialPhoto.startsWith('data:image/') ? initialPhoto : '';
  const initialUrlValue = uploadedPhotoDataUrl ? '' : initialPhoto;

  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');

  modal.innerHTML = `
    <section class="modal">
      <div class="modal-head">
        <h2>${id ? 'Edit contact' : 'Add a contact'}</h2>
        <button type="button" class="icon-btn" data-close aria-label="Close modal">✕</button>
      </div>
      <form class="modal-form" id="contactForm">
        <label>First name
          <input name="firstName" required maxlength="60" value="${escapeHtml(c.firstName || '')}">
        </label>
        <label>Last name
          <input name="lastName" required maxlength="60" value="${escapeHtml(c.lastName || '')}">
        </label>
        <label>Email address
          <input name="email" type="email" value="${escapeHtml(c.email || '')}">
        </label>
        <label>Phone number
          <input name="phone" type="tel" value="${escapeHtml(c.phone || '')}">
        </label>
        <label>Alternative phone
          <input name="alternativePhone" type="tel" value="${escapeHtml(c.alternativePhone || '')}">
        </label>
        <label>Company
          <input name="company" value="${escapeHtml(c.company || '')}">
        </label>
        <label>Job position
          <input name="jobPosition" value="${escapeHtml(c.jobPosition || '')}">
        </label>
        <label>Category
          <select name="category">
            ${cats.map((cat) => `<option value="${escapeHtml(cat)}" ${cat === selectedCategory ? 'selected' : ''}>${escapeHtml(cat)}</option>`).join('')}
          </select>
        </label>
        <label>Birthday
          <input name="birthday" type="date" value="${escapeHtml(c.birthday || '')}">
        </label>
        <label>Profile picture URL
          <input name="profilePicture" type="url" placeholder="https://…" value="${escapeHtml(initialUrlValue)}">
        </label>
        <div class="wide">
          <label>Or upload contact photo (PNG, JPG, GIF, WEBP · max 1.5 MB)
            <input
              type="file"
              id="contactPhotoFile"
              accept="image/png,image/jpeg,image/gif,image/webp"
            >
          </label>
          <div style="display:flex;align-items:center;gap:12px;margin-top:10px;">
            <div class="avatar" id="contactPhotoPreview" aria-label="Contact photo preview"></div>
            <button type="button" class="btn secondary" id="clearContactPhotoBtn">Remove photo</button>
          </div>
        </div>
        <label class="wide">Address
          <input name="address" value="${escapeHtml(c.address || '')}">
        </label>
        <label class="wide">Notes
          <textarea name="notes">${escapeHtml(c.notes || '')}</textarea>
        </label>
        <label class="check wide">
          <input type="checkbox" name="isFavorite" ${c.isFavorite ? 'checked' : ''}>
          Add to favorites
        </label>
        <div class="modal-actions">
          <button type="button" class="btn secondary" data-close>Cancel</button>
          <button class="btn primary" type="submit">Save contact</button>
        </div>
      </form>
    </section>
  `;

  modalRoot.append(modal);
  const closeModal = attachModalDismiss(modal);

  const formEl = modal.querySelector('form');
  const firstNameInput = formEl.querySelector('input[name="firstName"]');
  const lastNameInput = formEl.querySelector('input[name="lastName"]');
  const urlInput = formEl.querySelector('input[name="profilePicture"]');
  const fileInput = formEl.querySelector('#contactPhotoFile');
  const previewEl = formEl.querySelector('#contactPhotoPreview');
  const clearPhotoBtn = formEl.querySelector('#clearContactPhotoBtn');

  const refreshPreview = () => {
    const activePhoto = uploadedPhotoDataUrl || String(urlInput?.value || '').trim();
    renderContactAvatarPreview(
      previewEl,
      activePhoto,
      firstNameInput?.value || '',
      lastNameInput?.value || ''
    );
  };

  refreshPreview();
  firstNameInput?.focus();

  fileInput?.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;

    if (!/^image\/(png|jpe?g|gif|webp)$/i.test(file.type)) {
      fileInput.value = '';
      toast('Choose a PNG, JPG, GIF, or WEBP image.', true);
      return;
    }

    if (file.size > MAX_CONTACT_PHOTO_BYTES) {
      fileInput.value = '';
      toast('Photo must be 1.5 MB or smaller.', true);
      return;
    }

    try {
      uploadedPhotoDataUrl = await readFileAsDataUrl(file);
      if (urlInput) urlInput.value = '';
      refreshPreview();
      toast('Photo ready to save.');
    } catch (err) {
      console.error(err);
      toast('Could not read the selected photo.', true);
    }
  });

  urlInput?.addEventListener('input', () => {
    if (String(urlInput.value || '').trim()) {
      uploadedPhotoDataUrl = '';
      if (fileInput) fileInput.value = '';
    }
    refreshPreview();
  });

  firstNameInput?.addEventListener('input', refreshPreview);
  lastNameInput?.addEventListener('input', refreshPreview);

  clearPhotoBtn?.addEventListener('click', () => {
    uploadedPhotoDataUrl = '';
    if (fileInput) fileInput.value = '';
    if (urlInput) urlInput.value = '';
    refreshPreview();
  });

  formEl.onsubmit = async (e) => {
    e.preventDefault();
    await Store.ready();

    const formData = new FormData(e.currentTarget);
    const firstName = String(formData.get('firstName') || '').trim();
    const lastName = String(formData.get('lastName') || '').trim();
    const email = String(formData.get('email') || '').trim();
    const phone = String(formData.get('phone') || '').trim();
    const urlValue = String(formData.get('profilePicture') || '').trim();
    const profilePicture = uploadedPhotoDataUrl || urlValue;

    if (!firstName || !lastName) {
      toast('First and last name are required.', true);
      return;
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast('Enter a valid email address.', true);
      return;
    }

    if (phone && !/^[+()\d\s.-]{7,20}$/.test(phone)) {
      toast('Enter a valid phone number.', true);
      return;
    }

    if (profilePicture && !SAFE_PHOTO_RE.test(profilePicture)) {
      toast(
        'Photo must be a valid http(s) URL or an uploaded image (PNG, JPG, GIF, WEBP).',
        true
      );
      return;
    }

    const now = new Date().toISOString();
    const nextContact = {
      ...c,
      id: c.id || Store.uid(),
      userId: currentSessionUser.id,
      firstName,
      lastName,
      email,
      phone,
      alternativePhone: String(formData.get('alternativePhone') || '').trim(),
      company: String(formData.get('company') || '').trim(),
      jobPosition: String(formData.get('jobPosition') || '').trim(),
      category: String(formData.get('category') || selectedCategory),
      birthday: String(formData.get('birthday') || ''),
      profilePicture,
      address: String(formData.get('address') || '').trim(),
      notes: String(formData.get('notes') || '').trim(),
      isFavorite: formData.get('isFavorite') === 'on',
      createdAt: c.createdAt || now,
      updatedAt: now,
    };

    await Store.saveContact(nextContact);
    closeModal();
    toast(id ? 'Contact updated.' : 'Contact added.');
    await renderCurrent();
  };
}

function viewContact(id) {
  const modalRoot = $('#modalRoot');
  if (!modalRoot) return;

  const c = Store.userContacts(currentSessionUser?.id).find((x) => x.id === id);
  if (!c) return;

  const fullName = `${c.firstName || ''} ${c.lastName || ''}`.trim() || 'Unnamed Contact';
  const roleLine = [
    c.jobPosition ? escapeHtml(c.jobPosition) : '',
    c.company ? `at ${escapeHtml(c.company)}` : '',
  ].filter(Boolean).join(' ');

  const avatarHtml = isSafeImageUrl(c.profilePicture)
    ? `<img src="${escapeHtml(c.profilePicture)}" alt="${escapeHtml(fullName)}">`
    : escapeHtml(initials(c).toUpperCase() || '?');

  const fields = [
    ['Email', c.email],
    ['Phone', c.phone],
    ['Alternative phone', c.alternativePhone],
    ['Company', c.company],
    ['Address', c.address],
    ['Birthday', c.birthday],
    ['Notes', c.notes],
  ];

  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');

  modal.innerHTML = `
    <section class="modal">
      <div class="modal-head">
        <h2>Contact details</h2>
        <button type="button" class="icon-btn" data-close aria-label="Close modal">✕</button>
      </div>
      <div class="profile-detail">
        <div class="avatar">${avatarHtml}</div>
        <div>
          <h2>${escapeHtml(fullName)}</h2>
          <p class="muted">${roleLine}</p>
          <p>${escapeHtml(c.category || 'Others')}${c.isFavorite ? ' · ★ Favorite' : ''}</p>
        </div>
        <div class="detail-grid">
          ${fields.map(([label, val]) => `
            <div>
              <span>${escapeHtml(label)}</span>
              ${escapeHtml(val || '—')}
            </div>
          `).join('')}
        </div>
      </div>
    </section>
  `;

  modalRoot.append(modal);
  attachModalDismiss(modal);
  modal.querySelector('[data-close]')?.focus();
}

/* ---------------------------------------------------------------------
   4. PAGE RENDER HOOK & AUTHENTICATED SHELL INITIALIZATION
   --------------------------------------------------------------------- */

function renderCurrent() {}

const appReady = (async () => {
  await Store.ready();

  const sessionUser = Store.currentUser();
  if (!sessionUser) {
    location.replace('index.html');
    return null;
  }

  currentSessionUser = sessionUser;

  const sideUserEl = $('#sideUser');
  const topUserEl = $('#topUser');
  if (sideUserEl) sideUserEl.textContent = sessionUser.fullName;
  if (topUserEl) topUserEl.textContent = sessionUser.fullName;

  const page = document.body.dataset.page;
  const activeNav = document.querySelector(`[data-nav="${page}"]`);
  if (activeNav) activeNav.classList.add('active');

  if (page === 'contacts' && new URLSearchParams(location.search).get('recent')) {
    document.querySelector('[data-nav="recent"]')?.classList.add('active');
  }

  $('#logoutBtn')?.addEventListener('click', () => {
    if (confirm('Log out of Contactly?')) {
      Store.clearSession();
      location.href = 'index.html';
    }
  });

  $('#menuBtn')?.addEventListener('click', () => {
    $('#sidebar')?.classList.toggle('open');
  });

  await renderCurrent();
  return sessionUser;
})();