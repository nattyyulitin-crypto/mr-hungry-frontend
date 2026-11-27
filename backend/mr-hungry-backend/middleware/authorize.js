function authorize(...allowedRoles) {
  return (req, res, next) => {
    const role = String(req.user?.role || '').toLowerCase();

    if (!allowedRoles.includes(role)) {
      return res.status(403).json({ message: 'You are not allowed to do this.' });
    }
    next();
  };
}

module.exports = authorize;