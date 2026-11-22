/* =====================================================================
   CONTACTS PAGE — reads the optional recent=1 URL flag, loads category options,
   opens the add form, and dynamically searches/filters/sorts the user's own
   contacts. Search covers name, email, phone and company.
   ===================================================================== */

const list = $('#contactsList');
const search = $('#searchInput');
const filter = $('#categoryFilter');
const sort = $('#sortSelect');

const params = new URLSearchParams(location.search);
const recentOnly = params.get('recent') === '1';
const openAddOnLoad = params.get('action') === 'add';

const THIRTY_DAYS_MS = 30 * 86400000;

/* ---------------------------------------------------------------------
   1. INITIALIZATION & CONTROLS
   --------------------------------------------------------------------- */

if (recentOnly) {
  const titleEl = $('#contactsTitle');
  if (titleEl) titleEl.textContent = 'Recently added';
}

if (filter) {
  const categories = Store.categories() || [];
  const optionsHtml = categories
    .map((cat) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`)
    .join('');
  filter.insertAdjacentHTML('beforeend', optionsHtml);
}

$('#addContactBtn')?.addEventListener('click', () => openContactForm());

if (openAddOnLoad) {
  openContactForm();
}

/* ---------------------------------------------------------------------
   2. FILTERING, SORTING & RENDERING
   --------------------------------------------------------------------- */

function getTimestamp(isoValue) {
  const ms = Date.parse(isoValue || '');
  return Number.isNaN(ms) ? 0 : ms;
}

function getFullName(contact) {
  return `${contact.firstName || ''} ${contact.lastName || ''}`.trim();
}

function matchesSearch(contact, query) {
  if (!query) return true;
  const haystack = [
    contact.firstName,
    contact.lastName,
    contact.email,
    contact.phone,
    contact.company,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return haystack.includes(query);
}

function sortContacts(contacts, sortMode) {
  const copy = [...contacts];

  switch (sortMode) {
    case 'az':
      return copy.sort((a, b) => getFullName(a).localeCompare(getFullName(b)));
    case 'za':
      return copy.sort((a, b) => getFullName(b).localeCompare(getFullName(a)));
    case 'oldest':
      return copy.sort((a, b) => getTimestamp(a.createdAt) - getTimestamp(b.createdAt));
    case 'newest':
    default:
      return copy.sort((a, b) => getTimestamp(b.createdAt) - getTimestamp(a.createdAt));
  }
}

function renderContacts() {
  if (!list) return;

  const allUserContacts = Store.userContacts() || [];
  let filtered = allUserContacts;

  if (recentOnly) {
    const now = Date.now();
    filtered = filtered.filter((c) => now - getTimestamp(c.createdAt) < THIRTY_DAYS_MS);
  }

  const query = (search?.value || '').trim().toLowerCase();
  if (query) {
    filtered = filtered.filter((c) => matchesSearch(c, query));
  }

  const selectedCategory = filter?.value || '';
  if (selectedCategory) {
    filtered = filtered.filter((c) => (c.category || 'Others') === selectedCategory);
  }

  const sorted = sortContacts(filtered, sort?.value || 'newest');

  if (!sorted.length) {
    const hasFilterOrSearch = Boolean(query || selectedCategory || recentOnly);
    if (hasFilterOrSearch) {
      renderEmpty(
        list,
        'No matching contacts',
        'Try another search term, clear a filter, or add a new contact.'
      );
    } else {
      renderEmpty(list, 'No contacts yet', 'Add a contact to get started.');
    }
    return;
  }

  list.innerHTML = sorted.map(contactRow).join('');
  bindContactActions(list);
}

/* ---------------------------------------------------------------------
   3. EVENT BINDINGS & PAGE HOOK
   --------------------------------------------------------------------- */

[search, filter, sort].forEach((control) => {
  control?.addEventListener('input', renderContacts);
  control?.addEventListener('change', renderContacts);
});

renderCurrent = renderContacts;
renderContacts();