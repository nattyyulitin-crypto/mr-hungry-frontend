const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
const mysql = require('mysql2/promise');

// Source = your local database (.env). Destination = TiDB (.env.tidb)
function loadEnv(fileName) {
  return dotenv.parse(fs.readFileSync(path.join(__dirname, '..', fileName)));
}

function connect(env, useDatabase) {
  return mysql.createConnection({
    host: env.DB_HOST,
    port: Number(env.DB_PORT) || 3306,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: useDatabase ? env.DB_NAME : undefined,
    ssl: env.DB_SSL === 'true' ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined,
    dateStrings: true
  });
}

async function main() {
  const sourceEnv = loadEnv('.env');
  const targetEnv = loadEnv('.env.tidb');

  const source = await connect(sourceEnv, true);
  const target = await connect(targetEnv, false);

  try {
    console.log(`Copying "${sourceEnv.DB_NAME}" (local) -> "${targetEnv.DB_NAME}" (TiDB)`);

    await target.query(`CREATE DATABASE IF NOT EXISTS \`${targetEnv.DB_NAME}\``);
    await target.query(`USE \`${targetEnv.DB_NAME}\``);
    await target.query('SET foreign_key_checks = 0');

    const [tableRows] = await source.query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'");
    const tables = tableRows.map((row) => Object.values(row)[0]);

    for (const table of tables) {
      const [[createRow]] = await source.query(`SHOW CREATE TABLE \`${table}\``);

      await target.query(`DROP TABLE IF EXISTS \`${table}\``);
      await target.query(createRow['Create Table']);

      const [rows] = await source.query(`SELECT * FROM \`${table}\``);

      if (rows.length > 0) {
        const columns = Object.keys(rows[0]);
        const columnList = columns.map((c) => `\`${c}\``).join(', ');
        const values = rows.map((row) => columns.map((c) => row[c]));

        await target.query(`INSERT INTO \`${table}\` (${columnList}) VALUES ?`, [values]);
      }

      console.log(`  ${table}: ${rows.length} row(s) copied`);
    }

    console.log('Done. Your TiDB database is ready.');
  } catch (error) {
    console.error('Copy failed:', error.message);
    process.exitCode = 1;
  } finally {
    await source.end();
    await target.end();
  }
}

main();