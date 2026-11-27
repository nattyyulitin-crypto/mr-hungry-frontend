function createAuditLogService(db) {
  async function ensureLogTables() {
    try {
      await db.query(`
        CREATE TABLE IF NOT EXISTS login_logs (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id INT NULL,
          email VARCHAR(255) NOT NULL,
          role VARCHAR(50) NULL,
          status VARCHAR(50) NOT NULL,
          message VARCHAR(255) NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      await db.query(`
        CREATE TABLE IF NOT EXISTS order_logs (
          id INT AUTO_INCREMENT PRIMARY KEY,
          order_id INT NOT NULL,
          action VARCHAR(100) NOT NULL,
          details VARCHAR(255) NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);
    } catch (err) {
      console.error('Log table setup note:', err?.message || err);
    }
  }

  async function recordLoginLog(payload) {
    try {
      await db.query(
        'INSERT INTO login_logs (user_id, email, role, status, message) VALUES (?, ?, ?, ?, ?)',
        [
          payload.userId || null,
          payload.email,
          payload.role || null,
          payload.status,
          payload.message || null
        ]
      );
    } catch (_) {}
  }

  async function recordOrderLog(orderId, action, details) {
    try {
      await db.query(
        'INSERT INTO order_logs (order_id, action, details) VALUES (?, ?, ?)',
        [orderId, action, details || null]
      );
    } catch (_) {}
  }

  return {
    ensureLogTables,
    recordLoginLog,
    recordOrderLog
  };
}

module.exports = createAuditLogService;