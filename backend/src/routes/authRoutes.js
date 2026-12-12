const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { requireAuth, JWT_SECRET } = require('../middleware/authMiddleware');

const router = express.Router();

// Ensure users table and required columns exist in Neon PostgreSQL
async function ensureUsersTable() {
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        full_name VARCHAR(120) NOT NULL,
        email VARCHAR(150) UNIQUE NOT NULL,
        phone VARCHAR(30),
        password_hash TEXT NOT NULL,
        farm_cluster VARCHAR(150) DEFAULT 'PUNE RURAL IRRIGATION',
        role VARCHAR(50) DEFAULT 'OPERATOR',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await db.query(`
      ALTER TABLE users
      ADD COLUMN IF NOT EXISTS phone VARCHAR(30),
      ADD COLUMN IF NOT EXISTS farm_cluster VARCHAR(150) DEFAULT 'PUNE RURAL IRRIGATION',
      ADD COLUMN IF NOT EXISTS role VARCHAR(50) DEFAULT 'OPERATOR';
    `);

    // Remove legacy NOT NULL constraints from older table columns (e.g., phone)
    const legacyCols = await db.query(`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'users'
        AND is_nullable = 'NO'
        AND column_name NOT IN ('id', 'full_name', 'email', 'password_hash')
    `);

    for (const row of legacyCols.rows) {
      const col = row.column_name.replace(/"/g, '""');
      await db.query(`ALTER TABLE users ALTER COLUMN "${col}" DROP NOT NULL;`);
    }
  } catch (err) {
    console.error('Failed to verify users table:', err.message);
  }
}

const tableReady = ensureUsersTable();

function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      phone: user.phone || null,
      farm_cluster: user.farm_cluster,
      role: user.role,
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

// POST /api/auth/register - Create a new operator account
router.post('/register', async (req, res, next) => {
  try {
    await tableReady;

    const fullName = String(req.body.full_name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const phone = String(req.body.phone || '').trim() || null;
    const password = String(req.body.password || '');
    const farmCluster =
      String(req.body.farm_cluster || '').trim().toUpperCase() || 'PUNE RURAL IRRIGATION';

    if (!fullName || !email || !password) {
      return res.status(400).json({ error: 'Full name, email, and password are required.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    const existing = await db.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const insertRes = await db.query(
      `
      INSERT INTO users (full_name, email, phone, password_hash, farm_cluster)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, full_name, email, phone, farm_cluster, role, created_at
      `,
      [fullName, email, phone, passwordHash, farmCluster]
    );

    const user = insertRes.rows[0];
    const token = signToken(user);

    res.status(201).json({
      message: 'Registration successful',
      token,
      user,
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/login - Authenticate existing operator
router.post('/login', async (req, res, next) => {
  try {
    await tableReady;

    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const userRes = await db.query(
      'SELECT id, full_name, email, phone, password_hash, farm_cluster, role FROM users WHERE email = $1',
      [email]
    );

    if (userRes.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const dbUser = userRes.rows[0];
    const isMatch = await bcrypt.compare(password, dbUser.password_hash);

    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const user = {
      id: dbUser.id,
      full_name: dbUser.full_name,
      email: dbUser.email,
      phone: dbUser.phone || null,
      farm_cluster: dbUser.farm_cluster,
      role: dbUser.role,
    };

    const token = signToken(user);

    res.status(200).json({
      message: 'Login successful',
      token,
      user,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/auth/me - Return current authenticated operator
router.get('/me', requireAuth, (req, res) => {
  res.status(200).json({ user: req.user });
});

module.exports = router;