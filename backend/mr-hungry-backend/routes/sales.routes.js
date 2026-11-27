const express = require('express');
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');

function createSalesRoutes(salesController) {
  const router = express.Router();

  router.get('/api/admin/sales', authenticate, authorize('admin'), salesController.getSalesSummary);

  return router;
}

module.exports = createSalesRoutes;