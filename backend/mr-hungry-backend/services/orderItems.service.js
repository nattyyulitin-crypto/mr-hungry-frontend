function createOrderItemsService(db) {
  async function attachOrderItems(orders) {
    if (!Array.isArray(orders) || orders.length === 0) {
      return orders || [];
    }

    for (const order of orders) {
      order.items = [];
    }

    const orderIds = orders
      .map((o) => Number(o.id))
      .filter((id) => Number.isInteger(id) && id > 0);

    if (orderIds.length === 0) {
      return orders;
    }

    const [rows] = await db.query(
      `SELECT oi.id, oi.order_id, oi.menu_item_id, oi.quantity, oi.price,
              m.name AS name
       FROM order_items oi
       LEFT JOIN menu_items m ON m.id = oi.menu_item_id
       WHERE oi.order_id IN (?)
       ORDER BY oi.id ASC`,
      [orderIds]
    );

    const itemsByOrderId = new Map();
    for (const row of rows) {
      const oid = Number(row.order_id);
      if (!itemsByOrderId.has(oid)) {
        itemsByOrderId.set(oid, []);
      }
      itemsByOrderId.get(oid).push({
        id: row.id,
        menu_item_id: row.menu_item_id,
        name: row.name || 'Menu Item',
        quantity: Math.max(1, Number(row.quantity) || 1),
        price: Number(row.price) || 0
      });
    }

    for (const order of orders) {
      order.items = itemsByOrderId.get(Number(order.id)) || [];
    }

    return orders;
  }

  return { attachOrderItems };
}

module.exports = createOrderItemsService;