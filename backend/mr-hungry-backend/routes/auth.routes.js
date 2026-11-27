const express = require('express');

function createAuthRoutes(authController) {
  const router = express.Router();
  router.post('/api/auth/signup', authController.signup);
  router.post('/api/auth/login', authController.login);
  return router;
}

module.exports = createAuthRoutes;