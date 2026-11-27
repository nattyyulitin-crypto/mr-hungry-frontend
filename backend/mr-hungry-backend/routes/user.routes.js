const express = require('express');
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');

function createUserRoutes(userController) {
  const router = express.Router();

  router.patch('/api/users/:id/disable', authenticate, authorize('admin'), userController.disableAccount);
  router.patch('/api/users/:id/status', authenticate, authorize('admin'), userController.updateUserStatus);
  router.get('/api/admin/users', authenticate, authorize('admin'), userController.getAdminUsers);
  router.post('/api/admin/staff', authenticate, authorize('admin'), userController.createStaff);

  // Any logged-in user manages their own account
  router.patch('/api/account', authenticate, userController.updateAccount);
  router.delete('/api/account', authenticate, userController.deleteAccount);

  return router;
}

module.exports = createUserRoutes;