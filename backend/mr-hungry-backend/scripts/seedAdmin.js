require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('../db');

async function seedAdmin() {
  const name = process.env.ADMIN_NAME || 'Mr. Hungry Admin';
  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD || '');

  if (!email || password.length < 8) {
    console.error('Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 8 characters in .env');
    process.exit(1);
  }

  try {
    const [admins] = await db.query("SELECT id, email FROM users WHERE role = 'admin' LIMIT 1");
    if (admins.length > 0) {
      console.log(`Admin already exists: ${admins[0].email}. Nothing was changed.`);
      return;
    }

    const [sameEmail] = await db.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
    if (sameEmail.length > 0) {
      console.error('That email is already used by a non-admin account. Use a different ADMIN_EMAIL.');
      process.exit(1);
    }

    const hashed = await bcrypt.hash(password, 10);
    await db.query(
      'INSERT INTO users (name, email, password, role, status) VALUES (?, ?, ?, ?, ?)',
      [name, email, hashed, 'admin', 'active']
    );
    console.log(`Admin created: ${email}`);
  } catch (error) {
    console.error('Seed failed:', error.message);
    process.exit(1);
  } finally {
    await db.end();
  }
}

seedAdmin();