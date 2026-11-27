const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

function createAuthController(db, auditLogService) {
  function signToken(user) {
    return jwt.sign(
      { id: user.id, email: user.email, role: user.role || 'customer' },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
    );
  }

  async function signup(req, res) {
    try {
      const fullName = String(req.body.fullName || req.body.name || '').trim();
      const email = String(req.body.email || '').trim().toLowerCase();
      const password = String(req.body.password || '');

      if (!fullName || !email || !password) {
        return res.status(400).json({ message: 'Full name, email, and password are required.' });
      }

      const [existing] = await db.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
      if (existing.length > 0) {
        return res.status(409).json({ message: 'Email is already registered.' });
      }

      const hashedPassword = await bcrypt.hash(password, 10);

      const [result] = await db.query(
        'INSERT INTO users (name, email, password, role, status) VALUES (?, ?, ?, ?, ?)',
        [fullName, email, hashedPassword, 'customer', 'active']
      );

      const user = {
        id: result.insertId,
        fullName,
        name: fullName,
        email,
        role: 'customer',
        status: 'active'
      };

      return res.status(201).json({
        message: 'Account created successfully.',
        token: signToken(user),
        user
      });
    } catch (error) {
      console.error('Signup error:', error);
      return res.status(500).json({
        message: error?.message || 'Database error during sign up.'
      });
    }
  }

  async function login(req, res) {
    try {
      const email = String(req.body.email || '').trim().toLowerCase();
      const password = String(req.body.password || '');

      if (!email || !password) {
        return res.status(400).json({ message: 'Email and password are required.' });
      }

      const [rows] = await db.query(
        'SELECT id, name, email, password, role, status FROM users WHERE email = ? LIMIT 1',
        [email]
      );

      if (rows.length === 0) {
        await auditLogService.recordLoginLog({
          email,
          status: 'failed',
          message: 'Email not found'
        });
        return res.status(401).json({ message: 'Invalid email or password.' });
      }

      const dbUser = rows[0];

      if (String(dbUser.status || '').trim().toLowerCase() === 'disabled') {
        await auditLogService.recordLoginLog({
          userId: dbUser.id,
          email: dbUser.email,
          role: dbUser.role,
          status: 'blocked',
          message: 'Account disabled'
        });
        return res.status(403).json({
          message: 'This account has been disabled.'
        });
      }

      const storedPassword = String(dbUser.password || '');
      const isBcryptHash = storedPassword.startsWith('$2a$') || storedPassword.startsWith('$2b$');
      const passwordMatches = isBcryptHash
        ? await bcrypt.compare(password, storedPassword)
        : storedPassword === password;

      if (!passwordMatches) {
        await auditLogService.recordLoginLog({
          userId: dbUser.id,
          email: dbUser.email,
          role: dbUser.role,
          status: 'failed',
          message: 'Wrong password'
        });
        return res.status(401).json({ message: 'Invalid email or password.' });
      }

      await auditLogService.recordLoginLog({
        userId: dbUser.id,
        email: dbUser.email,
        role: dbUser.role || 'customer',
        status: 'success',
        message: 'Signed in'
      });

      const user = {
        id: dbUser.id,
        fullName: dbUser.name,
        name: dbUser.name,
        email: dbUser.email,
        role: dbUser.role || 'customer',
        status: dbUser.status || 'active'
      };

      return res.status(200).json({
        message: 'Login successful.',
        token: signToken(user),
        user
      });
    } catch (error) {
      console.error('Login error:', error);
      return res.status(500).json({
        message: error?.message || 'Database error during login.'
      });
    }
  }

  return { signup, login };
}

module.exports = createAuthController;