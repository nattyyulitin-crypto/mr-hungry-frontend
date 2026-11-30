const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');

async function main() {
  const [envFile, emailArg, newPassword] = process.argv.slice(2);

  if (!envFile || !emailArg || !newPassword) {
    console.error('Usage: node scripts/resetPassword.js .env.tidb admin@mrhungry.com NewPassword123');
    process.exit(1);
  }
  if (newPassword.length < 8) {
    console.error('The new password must be at least 8 characters.');
    process.exit(1);
  }

  const env = dotenv.parse(fs.readFileSync(path.join(__dirname, '..', envFile)));
  const email = emailArg.trim().toLowerCase();

  const db = await mysql.createConnection({
    host: env.DB_HOST,
    port: Number(env.DB_PORT) || 3306,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    ssl: env.DB_SSL === 'true' ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined
  });

  try {
    const [rows] = await db.query('SELECT id, role, status FROM users WHERE email = ? LIMIT 1', [email]);

    if (rows.length === 0) {
      console.log(`${envFile}: no account with the email ${email}.`);
      const [all] = await db.query('SELECT email, role FROM users ORDER BY id');
      console.log('Accounts found:');
      all.forEach((row) => console.log(`  ${row.email} (${row.role})`));
      process.exitCode = 1;
      return;
    }

    const hashed = await bcrypt.hash(newPassword, 10);
    await db.query("UPDATE users SET password = ?, status = 'active' WHERE id = ?", [hashed, rows[0].id]);

    console.log(`${envFile}: password updated for ${email} (role: ${rows[0].role}). The account is active.`);
  } catch (error) {
    console.error('Failed:', error.message);
    process.exitCode = 1;
  } finally {
    await db.end();
  }
}

main();