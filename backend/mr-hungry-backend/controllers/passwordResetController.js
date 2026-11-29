const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOKEN_MINUTES = 30;

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function createPasswordResetController(db, emailService, auditLogService) {
  async function ensureTable() {
    await db.query(`
      CREATE TABLE IF NOT EXISTS password_resets (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        token_hash CHAR(64) NOT NULL,
        expires_at DATETIME NOT NULL,
        used_at DATETIME NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_token_hash (token_hash)
      )
    `);
  }

  async function forgotPassword(req, res) {
    const generic = {
      message:
        'If that email is registered, a reset link has been sent. Please check your inbox and spam folder.'
    };

    try {
      const email = String(req.body.email || '').trim().toLowerCase();

      if (!EMAIL_PATTERN.test(email)) {
        return res.status(400).json({ message: 'Please enter a valid email address.' });
      }

      const [rows] = await db.query(
        'SELECT id, name, email, status FROM users WHERE email = ? LIMIT 1',
        [email]
      );

      // Same answer whether or not the account exists
      if (rows.length === 0 || String(rows[0].status).toLowerCase() === 'disabled') {
        return res.status(200).json(generic);
      }

      const user = rows[0];
      const token = crypto.randomBytes(32).toString('hex');

      await db.query(
        'INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE))',
        [user.id, hashToken(token), TOKEN_MINUTES]
      );

      const baseUrl = String(process.env.APP_URL || '').replace(/\/$/, '');
      const link = `${baseUrl}/reset-password?token=${token}`;

      try {
        await emailService.sendPasswordReset(user.email, user.name, link);
        await auditLogService.recordLoginLog({
          userId: user.id,
          email: user.email,
          status: 'reset_requested',
          message: 'Password reset email sent'
        });
      } catch (mailError) {
        console.error('Reset email failed:', mailError.message);

        // Demo fallback: show the link in the server log
        if (process.env.DEBUG_RESET_LINKS === 'true') {
          console.log('DEMO RESET LINK:', link);
        }
      }

      return res.status(200).json(generic);
    } catch (error) {
      console.error('Forgot password error:', error);
      return res.status(500).json({ message: 'Something went wrong. Please try again.' });
    }
  }

  async function resetPassword(req, res) {
    try {
      const token = String(req.body.token || '').trim();
      const password = String(req.body.password || '');

      if (!token) {
        return res.status(400).json({ message: 'This reset link is incomplete.' });
      }
      if (password.length < 8) {
        return res.status(400).json({ message: 'Password must be at least 8 characters.' });
      }

      const [rows] = await db.query(
        `SELECT id, user_id FROM password_resets
         WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW()
         LIMIT 1`,
        [hashToken(token)]
      );

      if (rows.length === 0) {
        return res.status(400).json({
          message: 'This reset link is invalid or has expired. Please request a new one.'
        });
      }

      const userId = rows[0].user_id;
      const hashed = await bcrypt.hash(password, 10);

      await db.query('UPDATE users SET password = ? WHERE id = ?', [hashed, userId]);
      await db.query('UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL', [userId]);

      await auditLogService.recordLoginLog({
        userId,
        email: '',
        status: 'password_reset',
        message: 'Password changed through reset link'
      });

      return res.status(200).json({ message: 'Your password was changed. You can log in now.' });
    } catch (error) {
      console.error('Reset password error:', error);
      return res.status(500).json({ message: 'Something went wrong. Please try again.' });
    }
  }

  return { ensureTable, forgotPassword, resetPassword };
}

module.exports = createPasswordResetController;