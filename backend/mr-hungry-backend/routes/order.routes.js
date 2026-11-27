const express = require('express');
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');

function createOrderRoutes(orderController) {
  const router = express.Router();

  // A customer can only read their own orders. Staff and admin can read any.
  function ownOrStaff(req, res, next) {
    const role = String(req.user?.role || '').toLowerCase();
    if (role === 'admin' || role === 'staff') return next();
    if (Number(req.params.customerId) === Number(req.user?.id)) return next();
    return res.status(403).json({ message: 'You are not allowed to view these orders.' });
  }

  // For customers, the buyer is always the logged-in user
  function useTokenCustomerId(req, res, next) {
    if (String(req.user?.role || '').toLowerCase() === 'customer') {
      req.body.customerId = req.user.id;
    }
    next();
  }

  router.get('/api/orders', authenticate, authorize('admin', 'staff'), orderController.getOrders);
  router.get('/api/orders/customer/:customerId', authenticate, ownOrStaff, orderController.getOrdersByCustomer);
  router.post('/api/orders', authenticate, useTokenCustomerId, orderController.createOrder);
  router.post('/api/staff/orders', authenticate, authorize('admin', 'staff'), orderController.createWalkInOrder);
  router.patch('/api/orders/:id/status', authenticate, authorize('admin', 'staff'), orderController.updateOrderStatus);

  router.get('/api/admin/orders', authenticate, authorize('admin', 'staff'), orderController.getAdminOrders);
  router.get('/api/admin/logs', authenticate, authorize('admin'), orderController.getAdminLogs);

  return router;
}

module.exports = createOrderRoutes;