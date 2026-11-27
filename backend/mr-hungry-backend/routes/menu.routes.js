const express = require('express');
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');

function createMenuRoutes(menuController) {
  const router = express.Router();
  const adminOnly = [authenticate, authorize('admin')];

  // Public: guests can browse
  router.get('/api/categories', menuController.getCategories);
  router.get('/api/menu-items', menuController.getMenuItems);

  // Admin only
  router.post('/api/admin/categories', ...adminOnly, menuController.createCategory);
  router.delete('/api/admin/categories/:id', ...adminOnly, menuController.deleteCategory);
  router.post('/api/admin/menu-items', ...adminOnly, menuController.createMenuItem);
  router.put('/api/admin/menu-items/:id', ...adminOnly, menuController.updateMenuItem);
  router.patch('/api/admin/menu-items/:id/price', ...adminOnly, menuController.updateMenuItemPrice);
  router.patch('/api/admin/menu-items/:id/availability', ...adminOnly, menuController.updateMenuItemAvailability);
  router.delete('/api/admin/menu-items/:id', ...adminOnly, menuController.deleteMenuItem);

  return router;
}

module.exports = createMenuRoutes;