/* =====================================================================
   STORAGE MODULE — SQLite persistence in the browser via sql.js.
   Initializes SQL.js WASM, creates tables, migrates legacy LocalStorage
   data if present, and saves SQLite snapshots back to LocalStorage.
   Preserves the Store API used across auth, app, and page scripts.
   ===================================================================== */

const Store = (() => {
  const DB_SNAPSHOT_KEY = 'contactly_sqlite_db_v1';
  const SESSION_STORAGE_KEY = 'contactly_session_v1';
  const LEGACY_KEYS = {
    users: 'contactly_users_v1',
    contacts: 'contactly_contacts_v1',
    categories: 'contactly_categories_v1',
    session: 'contactly_session_v1',
  };
  const DEFAULT_CATEGORIES = [
    'Family',
    'Friends',
    'Classmates',
    'Work',
    'Business',
    'Others',
  ];

  let db = null;
  let initPromise = null;

  // In-memory mirror so synchronous getters stay fast and compatible
  const cache = {
    users: [],
    contacts: [],
    categories: [...DEFAULT_CATEGORIES],
    session: null,
  };

  /* -------------------------------------------------------------------
     1. BASE64 & SNAPSHOT PERSISTENCE HELPERS
     ------------------------------------------------------------------- */

  function bytesToBase64(bytes) {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  function base64ToBytes(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  function persistSnapshot() {
    if (!db) return false;
    try {
      const exported = db.export();
      localStorage.setItem(DB_SNAPSHOT_KEY, bytesToBase64(exported));
      return true;
    } catch (err) {
      console.error('Failed to persist SQLite database:', err);
      alert('Could not save data. Browser storage may be full.');
      return false;
    }
  }

  function readJsonSafe(raw, fallback) {
    try {
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  /* -------------------------------------------------------------------
     2. SCHEMA, SEEDING & CACHE SYNCHRONIZATION
     ------------------------------------------------------------------- */

  function createSchema() {
    db.run(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        fullName TEXT NOT NULL,
        email TEXT NOT NULL,
        username TEXT NOT NULL,
        password TEXT NOT NULL,
        avatar TEXT DEFAULT '',
        createdAt TEXT,
        updatedAt TEXT
      );

      CREATE TABLE IF NOT EXISTS contacts (
        id TEXT PRIMARY KEY,
        userId TEXT NOT NULL,
        firstName TEXT NOT NULL,
        lastName TEXT NOT NULL,
        email TEXT DEFAULT '',
        phone TEXT DEFAULT '',
        alternativePhone TEXT DEFAULT '',
        company TEXT DEFAULT '',
        jobPosition TEXT DEFAULT '',
        category TEXT DEFAULT 'Others',
        birthday TEXT DEFAULT '',
        profilePicture TEXT DEFAULT '',
        address TEXT DEFAULT '',
        notes TEXT DEFAULT '',
        isFavorite INTEGER DEFAULT 0,
        createdAt TEXT,
        updatedAt TEXT
      );

      CREATE TABLE IF NOT EXISTS categories (
        position INTEGER PRIMARY KEY,
        name TEXT NOT NULL UNIQUE
      );

      CREATE TABLE IF NOT EXISTS session (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        userId TEXT NOT NULL,
        createdAt TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_contacts_userId ON contacts(userId);
    `);
  }

  function queryAll(sql, params = []) {
    const stmt = db.prepare(sql);
    stmt.bind(params);
    const rows = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject());
    }
    stmt.free();
    return rows;
  }

  function syncCacheFromDb() {
    if (!db) return;

    cache.users = queryAll('SELECT * FROM users').map((u) => ({
      id: u.id,
      fullName: u.fullName || '',
      email: u.email || '',
      username: u.username || '',
      password: u.password || '',
      avatar: u.avatar || '',
      createdAt: u.createdAt || '',
      updatedAt: u.updatedAt || '',
    }));

    cache.contacts = queryAll('SELECT * FROM contacts').map((c) => ({
      id: c.id,
      userId: c.userId,
      firstName: c.firstName || '',
      lastName: c.lastName || '',
      email: c.email || '',
      phone: c.phone || '',
      alternativePhone: c.alternativePhone || '',
      company: c.company || '',
      jobPosition: c.jobPosition || '',
      category: c.category || 'Others',
      birthday: c.birthday || '',
      profilePicture: c.profilePicture || '',
      address: c.address || '',
      notes: c.notes || '',
      isFavorite: Boolean(c.isFavorite),
      createdAt: c.createdAt || '',
      updatedAt: c.updatedAt || '',
    }));

    const catRows = queryAll('SELECT name FROM categories ORDER BY position ASC');
    cache.categories = catRows.map((r) => r.name);

    const sessRows = queryAll('SELECT userId, createdAt FROM session WHERE id = 1');
    cache.session = sessRows[0] || null;
  }

  function seedCategoriesIfEmpty() {
    const existing = queryAll('SELECT COUNT(*) AS cnt FROM categories')[0]?.cnt || 0;
    if (existing === 0) {
      db.run('BEGIN TRANSACTION');
      try {
        DEFAULT_CATEGORIES.forEach((name, idx) => {
          db.run('INSERT OR IGNORE INTO categories (position, name) VALUES (?, ?)', [
            idx,
            name,
          ]);
        });
        db.run('COMMIT');
      } catch (err) {
        db.run('ROLLBACK');
        throw err;
      }
    }
  }

  function migrateLegacyLocalStorageIfNeeded() {
    const hasSnapshot = Boolean(localStorage.getItem(DB_SNAPSHOT_KEY));
    if (hasSnapshot) return;

    const legacyUsers = readJsonSafe(localStorage.getItem(LEGACY_KEYS.users), []);
    const legacyContacts = readJsonSafe(localStorage.getItem(LEGACY_KEYS.contacts), []);
    const legacyCategories = readJsonSafe(
      localStorage.getItem(LEGACY_KEYS.categories),
      null
    );
    const legacySession = readJsonSafe(
      sessionStorage.getItem(LEGACY_KEYS.session) ||
        localStorage.getItem(LEGACY_KEYS.session),
      null
    );

    const hasAnyLegacy =
      legacyUsers.length > 0 ||
      legacyContacts.length > 0 ||
      Array.isArray(legacyCategories) ||
      Boolean(legacySession);

    if (!hasAnyLegacy) return;

    db.run('BEGIN TRANSACTION');
    try {
      for (const u of legacyUsers) {
        db.run(
          `INSERT OR REPLACE INTO users
           (id, fullName, email, username, password, avatar, createdAt, updatedAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            u.id,
            u.fullName || '',
            u.email || '',
            u.username || '',
            u.password || '',
            u.avatar || '',
            u.createdAt || '',
            u.updatedAt || '',
          ]
        );
      }

      for (const c of legacyContacts) {
        db.run(
          `INSERT OR REPLACE INTO contacts
           (id, userId, firstName, lastName, email, phone, alternativePhone,
            company, jobPosition, category, birthday, profilePicture, address,
            notes, isFavorite, createdAt, updatedAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            c.id,
            c.userId,
            c.firstName || '',
            c.lastName || '',
            c.email || '',
            c.phone || '',
            c.alternativePhone || '',
            c.company || '',
            c.jobPosition || '',
            c.category || 'Others',
            c.birthday || '',
            c.profilePicture || '',
            c.address || '',
            c.notes || '',
            c.isFavorite ? 1 : 0,
            c.createdAt || '',
            c.updatedAt || '',
          ]
        );
      }

      if (Array.isArray(legacyCategories) && legacyCategories.length > 0) {
        db.run('DELETE FROM categories');
        legacyCategories.forEach((name, idx) => {
          db.run('INSERT OR IGNORE INTO categories (position, name) VALUES (?, ?)', [
            idx,
            String(name),
          ]);
        });
      }

      if (legacySession && legacySession.userId) {
        db.run(
          'INSERT OR REPLACE INTO session (id, userId, createdAt) VALUES (1, ?, ?)',
          [legacySession.userId, legacySession.createdAt || new Date().toISOString()]
        );
      }

      db.run('COMMIT');
      persistSnapshot();
    } catch (err) {
      db.run('ROLLBACK');
      console.error('Legacy LocalStorage migration failed:', err);
    }
  }

  async function init() {
    if (db) return db;
    if (initPromise) return initPromise;

    initPromise = (async () => {
      if (typeof initSqlJs !== 'function') {
        throw new Error('sql.js not loaded. Include sql-wasm.js before js/storage.js.');
      }

      const SQL = await initSqlJs({
        locateFile: (file) =>
          `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/${file}`,
      });

      const savedSnapshot = localStorage.getItem(DB_SNAPSHOT_KEY);
      db = savedSnapshot
        ? new SQL.Database(base64ToBytes(savedSnapshot))
        : new SQL.Database();

      createSchema();
      migrateLegacyLocalStorageIfNeeded();
      seedCategoriesIfEmpty();
      syncCacheFromDb();
      persistSnapshot();

      return db;
    })();

    return initPromise;
  }

  // Kick off initialization immediately on script load
  init().catch((err) => console.error(err));

  /* -------------------------------------------------------------------
     3. PUBLIC STORE METHODS (COMPATIBLE WITH EXISTING CALLERS)
     ------------------------------------------------------------------- */

  const users = () => cache.users;
  const contacts = () => cache.contacts;
  const categories = () => cache.categories;
  const session = () => cache.session;

  function saveUsers(list) {
    const nextUsers = Array.isArray(list) ? list : [];
    cache.users = nextUsers;
    if (!db) return false;

    db.run('BEGIN TRANSACTION');
    try {
      db.run('DELETE FROM users');
      for (const u of nextUsers) {
        db.run(
          `INSERT INTO users
           (id, fullName, email, username, password, avatar, createdAt, updatedAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            u.id,
            u.fullName || '',
            u.email || '',
            u.username || '',
            u.password || '',
            u.avatar || '',
            u.createdAt || '',
            u.updatedAt || '',
          ]
        );
      }
      db.run('COMMIT');
      return persistSnapshot();
    } catch (err) {
      db.run('ROLLBACK');
      console.error('saveUsers failed:', err);
      return false;
    }
  }

  function saveContacts(list) {
    const nextContacts = Array.isArray(list) ? list : [];
    cache.contacts = nextContacts;
    if (!db) return false;

    db.run('BEGIN TRANSACTION');
    try {
      db.run('DELETE FROM contacts');
      for (const c of nextContacts) {
        db.run(
          `INSERT INTO contacts
           (id, userId, firstName, lastName, email, phone, alternativePhone,
            company, jobPosition, category, birthday, profilePicture, address,
            notes, isFavorite, createdAt, updatedAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            c.id,
            c.userId,
            c.firstName || '',
            c.lastName || '',
            c.email || '',
            c.phone || '',
            c.alternativePhone || '',
            c.company || '',
            c.jobPosition || '',
            c.category || 'Others',
            c.birthday || '',
            c.profilePicture || '',
            c.address || '',
            c.notes || '',
            c.isFavorite ? 1 : 0,
            c.createdAt || '',
            c.updatedAt || '',
          ]
        );
      }
      db.run('COMMIT');
      return persistSnapshot();
    } catch (err) {
      db.run('ROLLBACK');
      console.error('saveContacts failed:', err);
      return false;
    }
  }

  function saveCategories(list) {
    const nextCategories = Array.isArray(list) ? list : [];
    cache.categories = nextCategories;
    if (!db) return false;

    db.run('BEGIN TRANSACTION');
    try {
      db.run('DELETE FROM categories');
      nextCategories.forEach((name, idx) => {
        db.run('INSERT INTO categories (position, name) VALUES (?, ?)', [
          idx,
          String(name),
        ]);
      });
      db.run('COMMIT');
      return persistSnapshot();
    } catch (err) {
      db.run('ROLLBACK');
      console.error('saveCategories failed:', err);
      return false;
    }
  }

  function setSession(userId, remember) {
    const s = { userId, createdAt: new Date().toISOString() };
    cache.session = s;

    if (remember) {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
      if (db) {
        db.run(
          'INSERT OR REPLACE INTO session (id, userId, createdAt) VALUES (1, ?, ?)',
          [s.userId, s.createdAt]
        );
        return persistSnapshot();
      }
      return true;
    }

    try {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(s));
    } catch (err) {
      console.warn('sessionStorage write failed:', err);
    }
    if (db) {
      db.run('DELETE FROM session WHERE id = 1');
      persistSnapshot();
    }
    return true;
  }

  function getSession() {
    try {
      const tempSession = readJsonSafe(
        sessionStorage.getItem(SESSION_STORAGE_KEY),
        null
      );
      if (tempSession && tempSession.userId) return tempSession;
    } catch {
      // Ignore storage read issues and fall back to SQLite session
    }
    return cache.session;
  }

  function clearSession() {
    cache.session = null;
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    if (db) {
      db.run('DELETE FROM session WHERE id = 1');
      persistSnapshot();
    }
  }

  function currentUser() {
    const s = getSession();
    if (!s || !s.userId) return null;
    return cache.users.find((u) => u.id === s.userId) || null;
  }

  function userContacts(userId = currentUser()?.id) {
    if (!userId) return [];
    return cache.contacts.filter((c) => c.userId === userId);
  }

  function saveContact(contact) {
    const all = [...cache.contacts];
    const index = all.findIndex((c) => c.id === contact.id);
    if (index >= 0) {
      all[index] = contact;
    } else {
      all.push(contact);
    }
    return saveContacts(all);
  }

  function deleteContact(id) {
    const remaining = cache.contacts.filter((c) => c.id !== id);
    return saveContacts(remaining);
  }

  function uid() {
    return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  return {
    ready: init,
    users,
    contacts,
    categories,
    session,
    getSession,
    setSession,
    clearSession,
    currentUser,
    userContacts,
    saveUsers,
    saveContacts,
    saveCategories,
    saveContact,
    deleteContact,
    uid,
  };
})();