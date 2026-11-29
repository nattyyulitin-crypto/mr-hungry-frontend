const express = require('express');

function createAuthRoutes(authController, passwordResetController) {
  const router = express.Router();

  router.post('/api/auth/signup', authController.signup);
  router.post('/api/auth/login', authController.login);
  router.post('/api/auth/forgot-password', passwordResetController.forgotPassword);
  router.post('/api/auth/reset-password', passwordResetController.resetPassword);

  return router;
}

module.exports = createAuthRoutes;