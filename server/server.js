/* ==========================================================================
   EXPRESS + SQLITE SERVER (server/server.js)
   Serves Contactly frontend, photo uploads, and SQLite REST endpoints.
   ========================================================================== */

const fs = require('fs');
const path = require('path');
const express = require('express');
const multer = require('multer');
const cors = require('cors');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const projectRoot = path.join(__dirname, '..');
const uploadsDir = path.join(__dirname, 'uploads');

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure Multer for contact photo uploads
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    cb(null, `contact_${Date.now()}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB limit
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use('/uploads', express.static(uploadsDir));
app.use(express.static(projectRoot));

// Helper to run SQLite queries with Promises
const runAsync = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ id: this.lastID, changes: this.changes });
    });
  });

const allAsync = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });

const getAsync = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });

/* ==========================================================================
   PHOTO UPLOAD ROUTE
   ========================================================================== */

app.post('/api/upload', upload.single('photo'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No image file provided' });
  }
  return res.status(201).json({
    url: `/uploads/${req.file.filename}`,
    filename: req.file.filename
  });
});

/* ==========================================================================
   CONTACTS ROUTES (SQLITE)
   ========================================================================== */

app.get('/api/contacts', async (req, res) => {
  try {
    const { search = '', category = '', recent = '' } = req.query;
    let sql = 'SELECT * FROM contacts WHERE 1=1';
    const params = [];

    if (category) {
      sql += ' AND category = ?';
      params.push(category);
    }

    if (search.trim()) {
      const term = `%${search.trim().toLowerCase()}%`;
      sql += ` AND (
        LOWER(name) LIKE ? OR
        LOWER(email) LIKE ? OR
        LOWER(phone) LIKE ? OR
        LOWER(company) LIKE ?
      )`;
      params.push(term, term, term, term);
    }

    if (recent === '1') {
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      sql += ' AND datetime(created_at) >= datetime(?)';
      params.push(sevenDaysAgo);
    }

    sql += ' ORDER BY datetime(created_at) DESC';
    const rows = await allAsync(sql, params);

    res.json(
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        email: r.email || '',
        phone: r.phone || '',
        company: r.company || '',
        category: r.category || '',
        notes: r.notes || '',
        avatar: r.avatar || '',
        avatarUrl: r.avatar_url || '',
        isFavorite: Boolean(r.is_favorite),
        createdAt: r.created_at,
        updatedAt: r.updated_at
      }))
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/contacts', async (req, res) => {
  try {
    const now = new Date().toISOString();
    const c = req.body;
    const id = c.id || `cnt_${Date.now()}`;

    if (!c.name || !c.name.trim()) {
      return res.status(400).json({ error: 'Contact name is required' });
    }

    await runAsync(
      `INSERT INTO contacts (
        id, name, email, phone, company, category, notes, avatar, avatar_url, is_favorite, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        c.name.trim(),
        (c.email || '').trim(),
        (c.phone || '').trim(),
        (c.company || '').trim(),
        (c.category || '').trim(),
        (c.notes || '').trim(),
        c.avatar || '',
        (c.avatarUrl || '').trim(),
        c.isFavorite ? 1 : 0,
        c.createdAt || now,
        now
      ]
    );

    const created = await getAsync('SELECT * FROM contacts WHERE id = ?', [id]);
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/contacts/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await getAsync('SELECT * FROM contacts WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Contact not found' });
    }

    const c = req.body;
    const now = new Date().toISOString();

    await runAsync(
      `UPDATE contacts SET
        name = ?,
        email = ?,
        phone = ?,
        company = ?,
        category = ?,
        notes = ?,
        avatar = ?,
        avatar_url = ?,
        is_favorite = ?,
        updated_at = ?
      WHERE id = ?`,
      [
        (c.name ?? existing.name).trim(),
        (c.email ?? existing.email).trim(),
        (c.phone ?? existing.phone).trim(),
        (c.company ?? existing.company).trim(),
        (c.category ?? existing.category).trim(),
        (c.notes ?? existing.notes).trim(),
        c.avatar !== undefined ? c.avatar : existing.avatar,
        c.avatarUrl !== undefined ? c.avatarUrl.trim() : existing.avatar_url,
        c.isFavorite !== undefined ? (c.isFavorite ? 1 : 0) : existing.is_favorite,
        now,
        id
      ]
    );

    const updated = await getAsync('SELECT * FROM contacts WHERE id = ?', [id]);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/contacts/:id', async (req, res) => {
  try {
    const result = await runAsync('DELETE FROM contacts WHERE id = ?', [req.params.id]);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Contact not found' });
    }
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ==========================================================================
   CATEGORIES ROUTES (SQLITE)
   ========================================================================== */

app.get('/api/categories', async (_req, res) => {
  try {
    const rows = await allAsync(
      'SELECT id, name, created_at AS createdAt FROM categories ORDER BY name ASC'
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/categories', async (req, res) => {
  try {
    const name = (req.body.name || '').trim();
    if (!name) {
      return res.status(400).json({ error: 'Category name is required' });
    }
    const id = `cat_${Date.now()}`;
    await runAsync(
      'INSERT INTO categories (id, name, created_at) VALUES (?, ?, ?)',
      [id, name, new Date().toISOString()]
    );
    res.status(201).json({ id, name });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/categories/:id', async (req, res) => {
  try {
    await runAsync('DELETE FROM categories WHERE id = ?', [req.params.id]);
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Contactly Node + SQLite server running at http://localhost:${PORT}`);
});