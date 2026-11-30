const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
const mysql = require('mysql2/promise');

const q = (name) => `\`${name}\``;

function enumValues(type) {
  const match = /^enum\((.*)\)$/i.exec(String(type));
  if (!match) return null;
  return match[1].split(',').map((v) => v.trim().replace(/^'|'$/g, '').toLowerCase());
}

const SPECS = [
  {
    table: 'orders',
    columns: ['id', 'customer_id', 'customer_name', 'order_type', 'total_amount', 'payment_method', 'payment_proof', 'status', 'estimated_wait_minutes', 'created_at'],
    required: ['customer_id', 'customer_name', 'order_type', 'total_amount', 'payment_method', 'payment_proof', 'status', 'estimated_wait_minutes', 'created_at'],
    create: (name) => `
      CREATE TABLE ${q(name)} (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        customer_id INT NULL,
        customer_name VARCHAR(100) NULL,
        order_type VARCHAR(20) NOT NULL DEFAULT 'dine-in',
        total_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
        payment_method VARCHAR(20) NOT NULL DEFAULT 'counter',
        payment_proof VARCHAR(255) NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'received',
        estimated_wait_minutes INT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_orders_customer (customer_id),
        INDEX idx_orders_status (status)
      )`,
    check(cols, problems) {
      const status = cols.get('status');
      if (status) {
        const values = enumValues(status.Type);
        if (values) problems.push(`status is a fixed list (${values.join(', ')}), it must be plain text`);
        else if (!/^(varchar|char)/i.test(String(status.Type))) problems.push(`status has the type ${status.Type}`);
      }
      const customer = cols.get('customer_id');
      if (customer && customer.Null !== 'YES') problems.push('customer_id does not allow empty values (walk-in orders need that)');
    }
  },
  {
    table: 'order_items',
    columns: ['id', 'order_id', 'menu_item_id', 'quantity', 'price'],
    required: ['order_id', 'menu_item_id', 'quantity', 'price'],
    create: (name) => `
      CREATE TABLE ${q(name)} (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        order_id INT NOT NULL,
        menu_item_id INT NOT NULL,
        quantity INT NOT NULL DEFAULT 1,
        price DECIMAL(10,2) NOT NULL DEFAULT 0,
        INDEX idx_items_order (order_id)
      )`
  },
  {
    table: 'users',
    columns: ['id', 'name', 'email', 'password', 'role', 'status', 'created_at'],
    required: ['name', 'email', 'password', 'role', 'status'],
    create: (name) => `
      CREATE TABLE ${q(name)} (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(255) NOT NULL,
        password VARCHAR(255) NOT NULL,
        role VARCHAR(20) NOT NULL DEFAULT 'customer',
        status VARCHAR(20) NOT NULL DEFAULT 'active',
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_users_email (email)
      )`,
    check(cols, problems) {
      const role = enumValues(cols.get('role') && cols.get('role').Type);
      if (role && !['customer', 'staff', 'admin'].every((v) => role.includes(v))) {
        problems.push(`role only allows: ${role.join(', ')}`);
      }
      const status = enumValues(cols.get('status') && cols.get('status').Type);
      if (status && !['active', 'disabled'].every((v) => status.includes(v))) {
        problems.push(`status only allows: ${status.join(', ')}`);
      }
    }
  },
  {
    table: 'categories',
    columns: ['id', 'name', 'created_at'],
    required: ['name'],
    create: (name) => `
      CREATE TABLE ${q(name)} (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`
  },
  {
    table: 'menu_items',
    columns: ['id', 'category_id', 'name', 'description', 'price', 'image_url', 'is_available', 'created_at'],
    required: ['category_id', 'name', 'description', 'price', 'image_url', 'is_available'],
    create: (name) => `
      CREATE TABLE ${q(name)} (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        category_id INT NOT NULL,
        name VARCHAR(150) NOT NULL,
        description TEXT NULL,
        price DECIMAL(10,2) NOT NULL DEFAULT 0,
        image_url VARCHAR(500) NULL,
        is_available TINYINT(1) NOT NULL DEFAULT 1,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_menu_category (category_id)
      )`
  },
  {
    table: 'login_logs',
    columns: ['id', 'user_id', 'email', 'role', 'status', 'message', 'created_at'],
    required: ['user_id', 'email', 'role', 'status', 'message', 'created_at'],
    create: (name) => `
      CREATE TABLE ${q(name)} (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        user_id INT NULL,
        email VARCHAR(255) NOT NULL,
        role VARCHAR(50) NULL,
        status VARCHAR(50) NOT NULL,
        message VARCHAR(255) NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`
  },
  {
    table: 'order_logs',
    columns: ['id', 'order_id', 'action', 'details', 'created_at'],
    required: ['order_id', 'action', 'details', 'created_at'],
    create: (name) => `
      CREATE TABLE ${q(name)} (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        order_id INT NOT NULL,
        action VARCHAR(100) NOT NULL,
        details VARCHAR(255) NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`
  },
  {
    table: 'password_resets',
    columns: ['id', 'user_id', 'token_hash', 'expires_at', 'used_at', 'created_at'],
    required: ['user_id', 'token_hash', 'expires_at', 'used_at', 'created_at'],
    create: (name) => `
      CREATE TABLE ${q(name)} (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        token_hash CHAR(64) NOT NULL,
        expires_at DATETIME NOT NULL,
        used_at DATETIME NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_token_hash (token_hash)
      )`
  }
];

function findProblems(spec, cols) {
  const problems = [];
  const id = cols.get('id');

  if (!id) {
    problems.push('there is no id column');
  } else if (!/auto_increment/i.test(String(id.Extra))) {
    problems.push('id does not auto-number (new rows fail with "Field id doesn\'t have a default value")');
  }

  for (const name of spec.required) {
    if (!cols.has(name)) problems.push(`missing column: ${name}`);
  }

  if (spec.check) spec.check(cols, problems);
  return problems;
}

async function rebuild(db, spec, cols, total) {
  const table = spec.table;
  const fresh = `${table}__new`;
  const backup = `${table}__old`;

  await db.query(`DROP TABLE IF EXISTS ${q(fresh)}`);
  await db.query(`DROP TABLE IF EXISTS ${q(backup)}`);
  await db.query(spec.create(fresh));

  const shared = spec.columns.filter((c) => cols.has(c));
  if (shared.length > 0 && total > 0) {
    const list = shared.map(q).join(', ');
    await db.query(`INSERT INTO ${q(fresh)} (${list}) SELECT ${list} FROM ${q(table)}`);
  }

  const [countRows] = await db.query(`SELECT COUNT(*) AS total FROM ${q(fresh)}`);
  const copied = Number(countRows[0].total);

  if (copied !== Number(total)) {
    await db.query(`DROP TABLE ${q(fresh)}`);
    console.log(`   !! only ${copied} of ${total} rows could be copied. The old table was left untouched.`);
    process.exitCode = 1;
    return;
  }

  await db.query(`RENAME TABLE ${q(table)} TO ${q(backup)}, ${q(fresh)} TO ${q(table)}`);
  await db.query(`DROP TABLE ${q(backup)}`);
  console.log(`   -> rebuilt, ${copied} rows kept`);
}

async function main() {
  const args = process.argv.slice(2);
  const envFile = args.find((a) => a.startsWith('.env')) || '.env.tidb';
  const fix = args.includes('--fix');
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
    console.log(`Database: ${env.DB_NAME} @ ${env.DB_HOST} (from ${envFile})`);
    console.log(fix ? 'MODE: repair\n' : 'MODE: look only (add --fix to repair)\n');

    await db.query('SET foreign_key_checks = 0');

    const [tableRows] = await db.query('SHOW TABLES');
    const existing = new Set(tableRows.map((r) => String(Object.values(r)[0]).toLowerCase()));
    let problemTables = 0;

    for (const spec of SPECS) {
      const table = spec.table;

      if (!existing.has(table)) {
        problemTables++;
        console.log(`${table}: MISSING TABLE`);
        if (fix) {
          await db.query(spec.create(table));
          console.log('   -> created');
        }
        continue;
      }

      const [colRows] = await db.query(`SHOW COLUMNS FROM ${q(table)}`);
      const cols = new Map(colRows.map((c) => [c.Field, c]));
      const [countRows] = await db.query(`SELECT COUNT(*) AS total FROM ${q(table)}`);
      const total = Number(countRows[0].total);
      const problems = findProblems(spec, cols);

      if (problems.length === 0) {
        console.log(`${table}: OK (${total} rows)`);
        continue;
      }

      problemTables++;
      console.log(`${table}: PROBLEM (${total} rows)`);
      problems.forEach((p) => console.log(`   - ${p}`));

      if (fix) {
        try {
          await rebuild(db, spec, cols, total);
        } catch (error) {
          console.log(`   !! could not rebuild ${table}: ${error.message}`);
          process.exitCode = 1;
        }
      }
    }

    console.log('');
    if (problemTables === 0) {
      console.log('Result: every table is fine.');
    } else if (!fix) {
      console.log(`Result: ${problemTables} table(s) need repair. Run again with --fix.`);
    } else {
      console.log('Result: repair finished. Run the look-only command again to confirm.');
    }

    // Quick summary of what is stored
    try {
      const [users] = await db.query('SELECT email, role, status FROM users ORDER BY id');
      console.log('\nAccounts:');
      users.forEach((u) => console.log(`  ${u.email}  (${u.role}, ${u.status})`));
      if (!users.some((u) => u.role === 'admin')) console.log('  !! there is no admin account');

      const [[menu]] = await db.query('SELECT COUNT(*) AS total FROM menu_items');
      const [[orders]] = await db.query('SELECT COUNT(*) AS total FROM orders');
      console.log(`\nMenu items: ${menu.total}   Orders: ${orders.total}`);
    } catch (error) {
      console.log('\nCould not read the summary:', error.message);
    }
  } catch (error) {
    console.error('Failed:', error.message);
    process.exitCode = 1;
  } finally {
    await db.end();
  }
}

main();