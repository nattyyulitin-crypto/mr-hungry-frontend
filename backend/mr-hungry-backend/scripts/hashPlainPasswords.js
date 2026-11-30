const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');

async function main() {
  const args = process.argv.slice(2);
  const envFile = args.find((a) => a.startsWith('.env')) || '.env.tidb';
  const confirmed = args.includes('--yes');
  const env = dotenv.parse(fs.readFileSync(path.join(__dirname, '..', envFile)));

  const db = await mysql.createConnection({
    host: env.DB_HOST,
    port: Number(env.DB_PORT) || 3306,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    ssl: env.DB_SSL === 'true' ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined
  });

  try {
    const [rows] = await db.query("SELECT id, email, password FROM users WHERE password NOT LIKE '$2%'");

    if (rows.length === 0) {
      console.log(`${envFile}: all passwords are already hashed. Nothing to do.`);
      return;
    }

    console.log(`${envFile}: ${rows.length} account(s) with a plain-text password:`);
    rows.forEach((row) => console.log(`  #${row.id} ${row.email}`));

    if (!confirmed) {
      console.log('\nNothing was changed. Run again with --yes to hash them.');
      return;
    }

    for (const row of rows) {
      const hashed = await bcrypt.hash(String(row.password), 10);
      await db.query('UPDATE users SET password = ? WHERE id = ?', [hashed, row.id]);
    }
    console.log('Done. Those passwords are now hashed (the logins stay the same).');
  } catch (error) {
    console.error('Failed:', error.message);
    process.exitCode = 1;
  } finally {
    await db.end();
  }
}

main();