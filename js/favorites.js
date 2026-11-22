/* =====================================================================
   FAVORITES PAGE — displays only the signed-in user's starred contacts.
   Favorite toggles and other contact actions are connected through the
   shared contact action handlers.
   ===================================================================== */

const list = $('#favoritesList');

function getFullName(contact) {
  return `${contact.firstName || ''} ${contact.lastName || ''}`.trim();
}

/* ---------------------------------------------------------------------
   1. RENDER STARRED CONTACTS
   --------------------------------------------------------------------- */

function renderFavorites() {
  if (!list) return;

  const favorites = (Store.userContacts() || [])
    .filter((c) => Boolean(c.isFavorite))
    .sort((a, b) => getFullName(a).localeCompare(getFullName(b)));

  if (!favorites.length) {
    renderEmpty(
      list,
      'No favorites yet',
      'Star a contact to add it to this list.'
    );
    return;
  }

  list.innerHTML = favorites.map(contactRow).join('');
  bindContactActions(list);
}

/* ---------------------------------------------------------------------
   2. PAGE HOOK & INITIAL RENDER
   --------------------------------------------------------------------- */

renderCurrent = renderFavorites;
renderFavorites();