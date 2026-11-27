require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('../db');

async function createStaff() {
  const name = process.argv[2];
  const email = String(process.argv[3] || '').trim().toLowerCase();
  const password = process.argv[4];

  if (!name || !email || !password || password.length < 8) {
    console.error('Usage: node scripts/createStaff.js "Full Name" email password(8+ chars)');
    process.exit(1);
  }

  try {
    const [existing] = await db.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
    if (existing.length > 0) {
      console.error('That email is already registered.');
      process.exit(1);
    }

    const hashed = await bcrypt.hash(password, 10);
    await db.query(
      'INSERT INTO users (name, email, password, role, status) VALUES (?, ?, ?, ?, ?)',
      [name, email, hashed, 'staff', 'active']
    );
    console.log(`Staff account created: ${email}`);
  } catch (error) {
    console.error('Failed:', error.message);
    process.exit(1);
  } finally {
    await db.end();
  }
}

createStaff();