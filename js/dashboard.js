/* =====================================================================
   DASHBOARD PAGE — calculates total, favorite and recently-added counts;
   displays the latest contacts and attaches their view/edit/delete/favorite
   actions. renderCurrent is refreshed after any contact change.
   ===================================================================== */

const SEVEN_DAYS_MS = 7 * 86400000;
const RECENT_LIMIT = 6;

function getTimestamp(isoValue) {
  const ms = Date.parse(isoValue || '');
  return Number.isNaN(ms) ? 0 : ms;
}

/* ---------------------------------------------------------------------
   1. METRICS & RECENT CONTACTS RENDERING
   --------------------------------------------------------------------- */

function renderDashboard() {
  const contacts = Store.userContacts() || [];
  const now = Date.now();

  const totalCount = contacts.length;
  const favoriteCount = contacts.filter((c) => Boolean(c.isFavorite)).length;
  const recentCount = contacts.filter((c) => {
    const createdMs = getTimestamp(c.createdAt);
    return createdMs > 0 && now - createdMs <= SEVEN_DAYS_MS;
  }).length;

  const totalEl = $('#totalCount');
  const favoriteEl = $('#favoriteCount');
  const recentEl = $('#recentCount');

  if (totalEl) totalEl.textContent = String(totalCount);
  if (favoriteEl) favoriteEl.textContent = String(favoriteCount);
  if (recentEl) recentEl.textContent = String(recentCount);

  const recentListEl = $('#recentContacts');
  if (!recentListEl) return;

  const latestContacts = [...contacts]
    .sort((a, b) => getTimestamp(b.createdAt) - getTimestamp(a.createdAt))
    .slice(0, RECENT_LIMIT);

  if (!latestContacts.length) {
    renderEmpty(recentListEl);
    return;
  }

  recentListEl.innerHTML = latestContacts.map(contactRow).join('');
  bindContactActions(recentListEl);
}

/* ---------------------------------------------------------------------
   2. PAGE HOOK & INITIAL RENDER
   --------------------------------------------------------------------- */

renderCurrent = renderDashboard;
renderDashboard();