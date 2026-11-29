const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env.tidb') });
const fs = require('fs');
const mysql = require('mysql2/promise');

async function main() {
  const file = process.argv[2];
  if (!file) {
    console.error('Usage: node scripts/importSql.js "C:\\path\\to\\mrhungry.sql"');
    process.exit(1);
  }

  const sql = fs.readFileSync(file, 'utf8');
  const dbName = process.env.DB_NAME;

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    ssl: process.env.DB_SSL === 'true' ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined,
    multipleStatements: true
  });

  try {
    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);
    await connection.query(`USE \`${dbName}\``);
    await connection.query(sql);

    const [tables] = await connection.query('SHOW TABLES');
    console.log('Import finished. Tables:', tables.map((row) => Object.values(row)[0]).join(', '));
  } catch (error) {
    console.error('Import failed:', error.message);
    process.exit(1);
  } finally {
    await connection.end();
  }
}

main();