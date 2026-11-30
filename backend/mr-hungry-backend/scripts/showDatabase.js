const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
const mysql = require('mysql2/promise');

async function main() {
  const envFile = process.argv[2] || '.env.tidb';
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
    const local = ['localhost', '127.0.0.1'].includes(String(env.DB_HOST).toLowerCase());
    console.log(`File    : ${envFile}`);
    console.log(`Host    : ${env.DB_HOST}   Database: ${env.DB_NAME}`);
    console.log(local ? 'Type    : your LAPTOP database (XAMPP)\n' : 'Type    : an ONLINE database\n');

    const [tables] = await db.query('SHOW TABLES');
    for (const row of tables) {
      const name = Object.values(row)[0];
      const [[count]] = await db.query(`SELECT COUNT(*) AS total FROM \`${name}\``);
      console.log(`  ${name}: ${count.total} rows`);
    }

    const [dishes] = await db.query('SELECT id, name, image_url, is_available FROM menu_items ORDER BY id');
    console.log('\nMenu items:');
    dishes.forEach((d) => console.log(`  #${d.id} ${d.name}  | photo: ${d.image_url ? 'yes' : 'no'} | available: ${d.is_available}`));

    const [users] = await db.query('SELECT email, role, status FROM users ORDER BY id');
    console.log('\nAccounts:');
    users.forEach((u) => console.log(`  ${u.email} (${u.role}, ${u.status})`));
  } catch (error) {
    console.error('Failed:', error.message);
    process.exitCode = 1;
  } finally {
    await db.end();
  }
}

main();