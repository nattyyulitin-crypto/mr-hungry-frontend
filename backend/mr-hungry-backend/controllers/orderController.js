function createOrderController(db, auditLogService, orderItemsService) {
  function normalizeOrderType(value) {
    const type = String(value || 'dine-in').trim().toLowerCase().replace(/[_\s]/g, '-');
    if (type === 'dine-in') return 'dine-in';
    if (type === 'take-out' || type === 'takeout') return 'take-out';
    return null;
  }

  async function getOrders(req, res) {
    try {
      res.set('Cache-Control', 'no-store');
      const [rows] = await db.query('SELECT * FROM orders ORDER BY id DESC');
      await orderItemsService.attachOrderItems(rows);
      return res.status(200).json(rows);
    } catch (error) {
      console.error('Get orders error:', error);
      return res.status(500).json({ message: 'Failed to fetch orders.' });
    }
  }

  async function getOrdersByCustomer(req, res) {
    try {
      res.set('Cache-Control', 'no-store');
      const customerId = Number(req.params.customerId);

      if (!Number.isInteger(customerId) || customerId <= 0) {
        return res.status(400).json({ message: 'Invalid customer ID.' });
      }

      const [rows] = await db.query(
        'SELECT * FROM orders WHERE customer_id = ? ORDER BY id DESC',
        [customerId]
      );
      await orderItemsService.attachOrderItems(rows);
      return res.status(200).json(rows);
    } catch (error) {
      console.error('Get customer orders error:', error);
      return res.status(500).json({ message: 'Failed to load your orders.' });
    }
  }

  async function getAdminOrders(req, res) {
    try {
      res.set('Cache-Control', 'no-store');
      const [orders] = await db.query('SELECT * FROM orders ORDER BY id DESC');
      await orderItemsService.attachOrderItems(orders);
      return res.status(200).json(orders);
    } catch (error) {
      console.error('Admin get orders error:', error);
      return res.status(500).json({ message: 'Failed to load orders for admin.' });
    }
  }

  async function updateOrderStatus(req, res) {
    try {
      const orderId = Number(req.params.id);
      const nextStatus = String(req.body.status || '').trim().toLowerCase();
      const allowedStatuses = ['received', 'preparing', 'ready', 'completed', 'cancelled'];

      if (!Number.isInteger(orderId) || orderId <= 0) {
        return res.status(400).json({ message: 'Invalid order ID.' });
      }
      if (!allowedStatuses.includes(nextStatus)) {
        return res.status(400).json({ message: 'Invalid order status.' });
      }

      // Optional estimated waiting time, in minutes
      const rawWait = req.body.estimatedWaitMinutes;
      let waitMinutes = null;
      if (rawWait !== undefined && rawWait !== null && rawWait !== '') {
        waitMinutes = Math.floor(Number(rawWait));
        if (!Number.isInteger(waitMinutes) || waitMinutes < 1 || waitMinutes > 240) {
          return res.status(400).json({ message: 'Waiting time must be from 1 to 240 minutes.' });
        }
      }

      const [result] =
        waitMinutes === null
          ? await db.query('UPDATE orders SET status = ? WHERE id = ?', [nextStatus, orderId])
          : await db.query(
              'UPDATE orders SET status = ?, estimated_wait_minutes = ? WHERE id = ?',
              [nextStatus, waitMinutes, orderId]
            );

      if (result.affectedRows === 0) {
        return res.status(404).json({ message: 'Order not found.' });
      }

      await auditLogService.recordOrderLog(
        orderId,
        'status_updated',
        `Status set to ${nextStatus}${waitMinutes ? `, wait ${waitMinutes} min` : ''} by ${req.user?.email || 'unknown'}`
      );

      return res.status(200).json({
        message: 'Order status updated.',
        id: orderId,
        status: nextStatus,
        estimatedWaitMinutes: waitMinutes
      });
    } catch (error) {
      console.error('Update order status error:', error);
      return res.status(500).json({ message: 'Failed to update order status.' });
    }
  }

  async function getAdminLogs(req, res) {
    try {
      let loginLogs = [];
      let orderLogs = [];

      try {
        const [lRows] = await db.query('SELECT * FROM login_logs ORDER BY id DESC LIMIT 50');
        loginLogs = lRows;
      } catch (_) {}

      try {
        const [oRows] = await db.query('SELECT * FROM order_logs ORDER BY id DESC LIMIT 50');
        orderLogs = oRows;
      } catch (_) {}

      return res.status(200).json({ loginLogs, orderLogs });
    } catch (error) {
      console.error('Get logs error:', error);
      return res.status(500).json({ message: 'Failed to load logs.' });
    }
  }

  // Checks the items against the menu and works out the total from database prices
  async function prepareItems(rawItems) {
    const quantityById = new Map();

    for (const raw of rawItems) {
      const itemId = Number(raw?.id);
      const quantity = Math.floor(Number(raw?.quantity));
      if (!Number.isInteger(itemId) || itemId <= 0) continue;
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
        return { error: 'Each item quantity must be from 1 to 50.' };
      }
      quantityById.set(itemId, (quantityById.get(itemId) || 0) + quantity);
    }

    if (quantityById.size === 0) {
      return { error: 'Order items are required.' };
    }

    const ids = [...quantityById.keys()];
    const [menuRows] = await db.query(
      'SELECT id, name, price, is_available FROM menu_items WHERE id IN (?)',
      [ids]
    );
    const menuById = new Map(menuRows.map((row) => [Number(row.id), row]));

    if (ids.some((id) => !menuById.has(id))) {
      return { error: 'Some items are no longer on the menu. Please re-add them.' };
    }

    const unavailable = ids
      .map((id) => menuById.get(id))
      .filter((row) => Number(row.is_available) !== 1);
    if (unavailable.length > 0) {
      const names = unavailable.map((row) => row.name).join(', ');
      return { error: `Not available right now: ${names}. Please remove them from the order.` };
    }

    let totalAmount = 0;
    const items = ids.map((id) => {
      const row = menuById.get(id);
      const quantity = quantityById.get(id);
      const price = Number(row.price) || 0;
      totalAmount += price * quantity;
      return { id, name: row.name, quantity, price };
    });

    return { items, totalAmount: Number(totalAmount.toFixed(2)) };
  }

  // Saves the order and its items together, or not at all
  async function saveOrder({
    customerId,
    customerName,
    orderType,
    paymentMethod,
    paymentProof,
    status,
    items,
    totalAmount
  }) {
    const connection = await db.getConnection();

    try {
      await connection.beginTransaction();

      const [orderResult] = await connection.query(
        `INSERT INTO orders
           (customer_id, customer_name, order_type, total_amount, payment_method, payment_proof, status)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [customerId, customerName, orderType, totalAmount, paymentMethod, paymentProof, status]
      );
      const orderId = orderResult.insertId;

      for (const item of items) {
        await connection.query(
          `INSERT INTO order_items (order_id, menu_item_id, quantity, price)
           VALUES (?, ?, ?, ?)`,
          [orderId, item.id, item.quantity, item.price]
        );
      }

      await connection.commit();
      return orderId;
    } catch (error) {
      try {
        await connection.rollback();
      } catch (_) {}
      throw error;
    } finally {
      connection.release();
    }
  }

  async function createOrder(req, res) {
    try {
      const customerId = Number(req.body.customerId);
      const orderType = normalizeOrderType(req.body.orderType);
      const paymentMethod = String(req.body.paymentMethod || 'counter').trim().toLowerCase();
      const paymentProof =
        paymentMethod === 'gcash' ? String(req.body.paymentProof || '').trim() || null : null;
      const rawItems = Array.isArray(req.body.items) ? req.body.items : [];

      if (!Number.isInteger(customerId) || customerId <= 0) {
        return res.status(400).json({ message: 'Valid customerId is required.' });
      }
      if (!orderType) {
        return res.status(400).json({ message: 'Order type must be dine-in or take-out.' });
      }
      if (!['counter', 'gcash'].includes(paymentMethod)) {
        return res.status(400).json({ message: 'Invalid payment method.' });
      }
      if (paymentMethod === 'gcash' && !paymentProof) {
        return res.status(400).json({ message: 'GCash reference number is required.' });
      }

      const prepared = await prepareItems(rawItems);
      if (prepared.error) {
        return res.status(400).json({ message: prepared.error });
      }

      const orderId = await saveOrder({
        customerId,
        customerName: null,
        orderType,
        paymentMethod,
        paymentProof,
        status: 'received',
        items: prepared.items,
        totalAmount: prepared.totalAmount
      });

      await auditLogService.recordOrderLog(
        orderId,
        'order_created',
        `Customer #${customerId}, ${orderType}, ${paymentMethod.toUpperCase()}, ₱${prepared.totalAmount.toFixed(2)}`
      );

      return res.status(201).json({
        message: 'Order placed successfully.',
        order: {
          id: orderId,
          customerId,
          orderType,
          totalAmount: prepared.totalAmount,
          paymentMethod,
          paymentProof,
          status: 'received',
          items: prepared.items
        }
      });
    } catch (error) {
      console.error('Create order error:', error);
      return res.status(500).json({ message: 'Failed to place the order. Please try again.' });
    }
  }

  // Staff or admin places an order for a customer without an account
  async function createWalkInOrder(req, res) {
    try {
      const customerName = String(req.body.customerName || '').trim().slice(0, 100) || 'Walk-in customer';
      const orderType = normalizeOrderType(req.body.orderType);
      const paymentMethod = String(req.body.paymentMethod || 'counter').trim().toLowerCase();
      const paymentProof =
        paymentMethod === 'gcash' ? String(req.body.paymentProof || '').trim() || null : null;
      const rawItems = Array.isArray(req.body.items) ? req.body.items : [];

      if (!orderType) {
        return res.status(400).json({ message: 'Order type must be dine-in or take-out.' });
      }
      if (!['counter', 'gcash'].includes(paymentMethod)) {
        return res.status(400).json({ message: 'Invalid payment method.' });
      }
      if (paymentMethod === 'gcash' && !paymentProof) {
        return res.status(400).json({ message: 'GCash reference number is required.' });
      }

      const prepared = await prepareItems(rawItems);
      if (prepared.error) {
        return res.status(400).json({ message: prepared.error });
      }

      // Staff takes or checks the payment on the spot, so the kitchen can start right away
      const orderId = await saveOrder({
        customerId: null,
        customerName,
        orderType,
        paymentMethod,
        paymentProof,
        status: 'preparing',
        items: prepared.items,
        totalAmount: prepared.totalAmount
      });

      await auditLogService.recordOrderLog(
        orderId,
        'walk_in_created',
        `Walk-in "${customerName}", ${orderType}, ${paymentMethod.toUpperCase()}, ₱${prepared.totalAmount.toFixed(2)}, by ${req.user?.email || 'staff'}`
      );

      return res.status(201).json({
        message: 'Walk-in order placed.',
        order: {
          id: orderId,
          customerName,
          orderType,
          totalAmount: prepared.totalAmount,
          paymentMethod,
          paymentProof,
          status: 'preparing',
          items: prepared.items
        }
      });
    } catch (error) {
      console.error('Create walk-in order error:', error);
      return res.status(500).json({ message: 'Failed to place the walk-in order.' });
    }
  }

  return {
    getOrders,
    getOrdersByCustomer,
    getAdminOrders,
    updateOrderStatus,
    getAdminLogs,
    createOrder,
    createWalkInOrder
  };
}

module.exports = createOrderController;