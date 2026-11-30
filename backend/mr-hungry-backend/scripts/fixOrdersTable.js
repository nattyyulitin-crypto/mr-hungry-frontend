const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
const mysql = require('mysql2/promise');

async function main() {
  const confirmed = process.argv.includes('--yes');
  const env = dotenv.parse(fs.readFileSync(path.join(__dirname, '..', '.env.tidb')));

  const db = await mysql.createConnection({
    host: env.DB_HOST,
    port: Number(env.DB_PORT) || 3306,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    ssl: env.DB_SSL === 'true' ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined
  });

  try {
    const [statusCol] = await db.query("SHOW COLUMNS FROM orders LIKE 'status'");
    const [[orderCount]] = await db.query('SELECT COUNT(*) AS total FROM orders');
    const [[itemCount]] = await db.query('SELECT COUNT(*) AS total FROM order_items');
    const [roleCol] = await db.query("SHOW COLUMNS FROM users LIKE 'role'");

    console.log('Current orders.status type:', statusCol[0] ? statusCol[0].Type : '(missing)');
    console.log('Current users.role type   :', roleCol[0] ? roleCol[0].Type : '(missing)');
    console.log(`Rows that would be deleted: ${orderCount.total} orders, ${itemCount.total} order items\n`);

    if (!confirmed) {
      console.log('Nothing was changed. To recreate the order tables, run again with --yes');
      return;
    }

    await db.query('SET foreign_key_checks = 0');
    await db.query('DROP TABLE IF EXISTS order_items');
    await db.query('DROP TABLE IF EXISTS orders');

    await db.query(`
      CREATE TABLE orders (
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
      )
    `);

    await db.query(`
      CREATE TABLE order_items (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        order_id INT NOT NULL,
        menu_item_id INT NOT NULL,
        quantity INT NOT NULL DEFAULT 1,
        price DECIMAL(10,2) NOT NULL DEFAULT 0,
        INDEX idx_items_order (order_id)
      )
    `);

    await db.query('SET foreign_key_checks = 1');

    const [after] = await db.query("SHOW COLUMNS FROM orders LIKE 'status'");
    console.log('Done. New orders.status type:', after[0].Type);
    console.log('The orders and order_items tables were recreated.');
  } catch (error) {
    console.error('Failed:', error.message);
    process.exitCode = 1;
  } finally {
    await db.end();
  }
}

main();