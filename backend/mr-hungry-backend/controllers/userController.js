const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function createUserController(db) {
  // Returns the target user, or sends an error response and returns null
  async function findManageableUser(req, res) {
    const userId = Number(req.params.id);

    if (!Number.isInteger(userId) || userId <= 0) {
      res.status(400).json({ message: 'Invalid user ID.' });
      return null;
    }

    const [rows] = await db.query('SELECT id, role FROM users WHERE id = ? LIMIT 1', [userId]);

    if (rows.length === 0) {
      res.status(404).json({ message: 'User not found.' });
      return null;
    }

    if (String(rows[0].role).toLowerCase() === 'admin') {
      res.status(403).json({ message: 'The admin account cannot be disabled.' });
      return null;
    }

    return rows[0];
  }

  async function disableAccount(req, res) {
    try {
      const target = await findManageableUser(req, res);
      if (!target) return;

      await db.query('UPDATE users SET status = ? WHERE id = ?', ['disabled', target.id]);

      return res.status(200).json({
        message: 'Account disabled successfully.',
        id: target.id,
        status: 'disabled'
      });
    } catch (error) {
      console.error('Failed to disable account:', error);
      return res.status(500).json({ message: 'Failed to disable account.' });
    }
  }

  async function updateUserStatus(req, res) {
    try {
      const nextStatus = String(req.body.status || '').trim().toLowerCase();

      if (!['active', 'disabled'].includes(nextStatus)) {
        return res.status(400).json({ message: 'Status must be active or disabled.' });
      }

      const target = await findManageableUser(req, res);
      if (!target) return;

      await db.query('UPDATE users SET status = ? WHERE id = ?', [nextStatus, target.id]);

      return res.status(200).json({
        message: `Account marked as ${nextStatus}.`,
        id: target.id,
        status: nextStatus
      });
    } catch (error) {
      console.error('Update user status error:', error);
      return res.status(500).json({ message: 'Failed to update user status.' });
    }
  }

  async function getAdminUsers(req, res) {
    try {
      // Deleted (anonymized) accounts are hidden from the list
      const [rows] = await db.query(
        `SELECT id, name, email, role, status, created_at
         FROM users
         WHERE email NOT LIKE 'deleted-%@deleted.invalid'
         ORDER BY id ASC`
      );
      return res.status(200).json(rows);
    } catch (error) {
      console.error('Admin get users error:', error);
      return res.status(500).json({ message: 'Failed to load users.' });
    }
  }

  async function createStaff(req, res) {
    try {
      const name = String(req.body.name || '').trim();
      const email = String(req.body.email || '').trim().toLowerCase();
      const password = String(req.body.password || '');

      if (!name || !email || !password) {
        return res.status(400).json({ message: 'Name, email, and password are required.' });
      }
      if (!EMAIL_PATTERN.test(email)) {
        return res.status(400).json({ message: 'Please enter a valid email address.' });
      }
      if (password.length < 8) {
        return res.status(400).json({ message: 'Password must be at least 8 characters.' });
      }

      const [existing] = await db.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
      if (existing.length > 0) {
        return res.status(409).json({ message: 'Email is already registered.' });
      }

      const hashed = await bcrypt.hash(password, 10);
      const [result] = await db.query(
        'INSERT INTO users (name, email, password, role, status) VALUES (?, ?, ?, ?, ?)',
        [name, email, hashed, 'staff', 'active']
      );

      return res.status(201).json({
        message: 'Staff account created.',
        user: { id: result.insertId, name, email, role: 'staff', status: 'active' }
      });
    } catch (error) {
      console.error('Create staff error:', error);
      return res.status(500).json({ message: 'Failed to create staff account.' });
    }
  }

  // The logged-in user updates their own name and, optionally, password
  async function updateAccount(req, res) {
    try {
      const userId = Number(req.user.id);
      const name = String(req.body.name || '').trim();
      const currentPassword = String(req.body.currentPassword || '');
      const newPassword = String(req.body.newPassword || '');

      if (!name) {
        return res.status(400).json({ message: 'Name is required.' });
      }
      if (name.length > 100) {
        return res.status(400).json({ message: 'Name is too long.' });
      }

      const [rows] = await db.query(
        'SELECT id, name, email, password, role, status FROM users WHERE id = ? LIMIT 1',
        [userId]
      );
      if (rows.length === 0) {
        return res.status(404).json({ message: 'Account not found.' });
      }
      const dbUser = rows[0];

      if (newPassword) {
        if (newPassword.length < 8) {
          return res.status(400).json({ message: 'New password must be at least 8 characters.' });
        }
        const matches = await bcrypt.compare(currentPassword, String(dbUser.password || ''));
        if (!matches) {
          return res.status(400).json({ message: 'Current password is incorrect.' });
        }
        const hashed = await bcrypt.hash(newPassword, 10);
        await db.query('UPDATE users SET name = ?, password = ? WHERE id = ?', [name, hashed, userId]);
      } else {
        await db.query('UPDATE users SET name = ? WHERE id = ?', [name, userId]);
      }

      return res.status(200).json({
        message: 'Account updated.',
        user: {
          id: dbUser.id,
          fullName: name,
          name,
          email: dbUser.email,
          role: dbUser.role,
          status: dbUser.status
        }
      });
    } catch (error) {
      console.error('Update account error:', error);
      return res.status(500).json({ message: 'Failed to update the account.' });
    }
  }

  // A customer deletes their own account. Old orders stay for the sales records.
  async function deleteAccount(req, res) {
    try {
      const userId = Number(req.user.id);
      const password = String(req.body.password || '');

      const [rows] = await db.query(
        'SELECT id, password, role FROM users WHERE id = ? LIMIT 1',
        [userId]
      );
      if (rows.length === 0) {
        return res.status(404).json({ message: 'Account not found.' });
      }
      if (String(rows[0].role).toLowerCase() !== 'customer') {
        return res.status(403).json({ message: 'Only customer accounts can be deleted here.' });
      }

      const matches = await bcrypt.compare(password, String(rows[0].password || ''));
      if (!matches) {
        return res.status(400).json({ message: 'Password is incorrect.' });
      }

      const unusableHash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10);
      await db.query(
        'UPDATE users SET name = ?, email = ?, password = ?, status = ? WHERE id = ?',
        ['Deleted user', `deleted-${userId}@deleted.invalid`, unusableHash, 'disabled', userId]
      );

      return res.status(200).json({ message: 'Your account has been deleted.' });
    } catch (error) {
      console.error('Delete account error:', error);
      return res.status(500).json({ message: 'Failed to delete the account.' });
    }
  }

  return {
    disableAccount,
    updateUserStatus,
    getAdminUsers,
    createStaff,
    updateAccount,
    deleteAccount
  };
}

module.exports = createUserController;