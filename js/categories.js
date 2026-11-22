/* =====================================================================
   CATEGORIES PAGE — creates custom groups, renames groups and deletes groups.
   On rename, matching contacts are updated. On deletion, affected contacts
   are reassigned to Others so no contact is left without a category.
   ===================================================================== */

const list = $('#categoryList');
const categoryForm = $('#categoryForm');

function getCategoryCounts(contacts) {
  const counts = new Map();
  for (const contact of contacts) {
    const cat = contact.category || 'Others';
    counts.set(cat, (counts.get(cat) || 0) + 1);
  }
  return counts;
}

function renderCategories() {
  if (!list) return;

  const cats = Store.categories() || [];
  const counts = getCategoryCounts(Store.userContacts() || []);

  if (!cats.length) {
    renderEmpty(list, 'No categories yet', 'Add a category above to organize your contacts.');
    return;
  }

  list.innerHTML = cats
    .map((category, index) => {
      const count = counts.get(category) || 0;
      const label = `${count} ${count === 1 ? 'contact' : 'contacts'}`;

      return `
        <div class="category-item">
          <span>
            ${escapeHtml(category)}
            <small class="muted">· ${escapeHtml(label)}</small>
          </span>
          <div class="category-actions">
            <button type="button" class="btn secondary" data-rename="${index}">Rename</button>
            <button type="button" class="btn danger" data-remove="${index}">Delete</button>
          </div>
        </div>
      `;
    })
    .join('');

  bindCategoryActions(cats);
}

function bindCategoryActions(cats) {
  if (!list) return;

  list.querySelectorAll('[data-rename]').forEach((btn) => {
    btn.onclick = async () => {
      const idx = Number(btn.dataset.rename);
      const oldName = cats[idx];
      if (!oldName) return;

      const rawName = prompt('Rename category:', oldName);
      if (rawName === null) return;

      const nextName = rawName.trim();
      if (!nextName) {
        return toast('Category name cannot be empty.', true);
      }

      if (nextName === oldName) return;

      const duplicate = cats.some(
        (c) => c.toLowerCase() === nextName.toLowerCase() && c !== oldName
      );
      if (duplicate) {
        return toast('Category already exists.', true);
      }

      const nextCats = cats.map((c) => (c === oldName ? nextName : c));
      const now = new Date().toISOString();
      const nextContacts = (Store.contacts() || []).map((contact) =>
        contact.userId === user.id && contact.category === oldName
          ? { ...contact, category: nextName, updatedAt: now }
          : contact
      );

      await Store.saveCategories(nextCats);
      await Store.saveContacts(nextContacts);
      renderCategories();
      toast('Category renamed.');
    };
  });

  list.querySelectorAll('[data-remove]').forEach((btn) => {
    btn.onclick = async () => {
      const idx = Number(btn.dataset.remove);
      const targetCat = cats[idx];
      if (!targetCat) return;

      if (cats.length <= 1) {
        return toast('Keep at least one category.', true);
      }

      const confirmed = confirm(
        `Delete "${targetCat}"? Contacts in it will move to Others.`
      );
      if (!confirmed) return;

      const remaining = cats.filter((c) => c !== targetCat);
      const hasOthers = remaining.some((c) => c.toLowerCase() === 'others');
      const finalCats = hasOthers ? remaining : [...remaining, 'Others'];

      const now = new Date().toISOString();
      const nextContacts = (Store.contacts() || []).map((contact) =>
        contact.userId === user.id && contact.category === targetCat
          ? { ...contact, category: 'Others', updatedAt: now }
          : contact
      );

      await Store.saveCategories(finalCats);
      await Store.saveContacts(nextContacts);
      renderCategories();
      toast('Category deleted.');
    };
  });
}

categoryForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const formData = new FormData(e.currentTarget);
  const name = String(formData.get('name') || '').trim();

  if (!name) {
    return toast('Enter a category name.', true);
  }

  const cats = Store.categories() || [];
  const exists = cats.some((c) => c.toLowerCase() === name.toLowerCase());
  if (exists) {
    return toast('Category already exists.', true);
  }

  await Store.saveCategories([...cats, name]);
  e.currentTarget.reset();
  renderCategories();
  toast('Category added.');
});

renderCurrent = renderCategories;
renderCategories();