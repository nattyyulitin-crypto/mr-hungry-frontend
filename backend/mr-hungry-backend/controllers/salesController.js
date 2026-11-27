function createSalesController(db) {
  async function getSalesSummary(req, res) {
    try {
      const [[totals]] = await db.query(
        `SELECT COUNT(*) AS completed_orders,
                COALESCE(SUM(total_amount), 0) AS total_revenue
         FROM orders
         WHERE status = 'completed'`
      );

      const [[today]] = await db.query(
        `SELECT COUNT(*) AS today_orders,
                COALESCE(SUM(total_amount), 0) AS today_revenue
         FROM orders
         WHERE status = 'completed' AND DATE(created_at) = CURDATE()`
      );

      const [byDay] = await db.query(
        `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS day,
                COUNT(*) AS orders,
                SUM(total_amount) AS revenue
         FROM orders
         WHERE status = 'completed' AND created_at >= (CURDATE() - INTERVAL 13 DAY)
         GROUP BY day
         ORDER BY day ASC`
      );

      const [topItems] = await db.query(
        `SELECT m.name AS name, SUM(oi.quantity) AS sold
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         JOIN menu_items m ON m.id = oi.menu_item_id
         WHERE o.status = 'completed'
         GROUP BY m.id, m.name
         ORDER BY sold DESC
         LIMIT 5`
      );

      const completedOrders = Number(totals.completed_orders) || 0;
      const totalRevenue = Number(totals.total_revenue) || 0;

      return res.status(200).json({
        totalRevenue,
        completedOrders,
        averageOrder: completedOrders > 0 ? Number((totalRevenue / completedOrders).toFixed(2)) : 0,
        todayRevenue: Number(today.today_revenue) || 0,
        todayOrders: Number(today.today_orders) || 0,
        byDay: byDay.map((row) => ({
          day: row.day,
          orders: Number(row.orders) || 0,
          revenue: Number(row.revenue) || 0
        })),
        topItems: topItems.map((row) => ({
          name: row.name,
          sold: Number(row.sold) || 0
        }))
      });
    } catch (error) {
      console.error('Sales summary error:', error);
      return res.status(500).json({ message: 'Failed to load the sales summary.' });
    }
  }

  return { getSalesSummary };
}

module.exports = createSalesController;