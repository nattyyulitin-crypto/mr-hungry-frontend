function createMenuController(db) {
  async function getCategories(req, res) {
    try {
      const [rows] = await db.query('SELECT id, name, created_at FROM categories ORDER BY id ASC');
      return res.status(200).json(rows);
    } catch (error) {
      console.error('Get categories error:', error);
      return res.status(500).json({ message: 'Failed to load categories.' });
    }
  }

  async function createCategory(req, res) {
    try {
      const name = String(req.body.name || '').trim();
      if (!name) {
        return res.status(400).json({ message: 'Category name is required.' });
      }
      const [result] = await db.query('INSERT INTO categories (name) VALUES (?)', [name]);
      return res.status(201).json({
        message: 'Category added.',
        category: { id: result.insertId, name }
      });
    } catch (error) {
      console.error('Create category error:', error);
      return res.status(500).json({ message: 'Failed to add category.' });
    }
  }

  async function deleteCategory(req, res) {
    try {
      const categoryId = Number(req.params.id);
      if (!Number.isInteger(categoryId) || categoryId <= 0) {
        return res.status(400).json({ message: 'Invalid category ID.' });
      }
      const [result] = await db.query('DELETE FROM categories WHERE id = ?', [categoryId]);
      if (result.affectedRows === 0) {
        return res.status(404).json({ message: 'Category not found.' });
      }
      return res.status(200).json({ message: 'Category deleted.' });
    } catch (error) {
      console.error('Delete category error:', error);
      return res.status(500).json({
        message: error?.sqlMessage || 'Failed to delete category (check if items still use it).'
      });
    }
  }

  async function getMenuItems(req, res) {
    try {
      const [rows] = await db.query(`
        SELECT m.id, m.category_id, c.name AS category_name, m.name, m.description,
               m.price, m.image_url, m.is_available, m.created_at
        FROM menu_items m
        LEFT JOIN categories c ON c.id = m.category_id
        ORDER BY m.id ASC
      `);
      return res.status(200).json(rows);
    } catch (error) {
      console.error('Get menu items error:', error);
      return res.status(500).json({ message: 'Failed to load menu items.' });
    }
  }

  async function createMenuItem(req, res) {
    try {
      const categoryId = Number(req.body.category_id);
      const name = String(req.body.name || '').trim();
      const description = String(req.body.description || '').trim();
      const price = Number(req.body.price);
      const imageUrl = String(req.body.image_url || '').trim() || null;
      const isAvailable = req.body.is_available === 0 || req.body.is_available === false ? 0 : 1;

      if (!Number.isInteger(categoryId) || categoryId <= 0 || !name || !Number.isFinite(price) || price < 0) {
        return res.status(400).json({ message: 'Valid category, name, and non-negative price are required.' });
      }

      const [result] = await db.query(
        `INSERT INTO menu_items (category_id, name, description, price, image_url, is_available)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [categoryId, name, description, price, imageUrl, isAvailable]
      );

      return res.status(201).json({
        message: 'Menu item added.',
        id: result.insertId
      });
    } catch (error) {
      console.error('Create menu item error:', error);
      return res.status(500).json({ message: error?.sqlMessage || 'Failed to create menu item.' });
    }
  }

  async function updateMenuItem(req, res) {
    try {
      const itemId = Number(req.params.id);
      const categoryId = Number(req.body.category_id);
      const name = String(req.body.name || '').trim();
      const description = String(req.body.description || '').trim();
      const price = Number(req.body.price);
      const imageUrl = String(req.body.image_url || '').trim() || null;
      const isAvailable = req.body.is_available === 0 || req.body.is_available === false ? 0 : 1;

      if (!Number.isInteger(itemId) || itemId <= 0) {
        return res.status(400).json({ message: 'Invalid menu item ID.' });
      }
      if (!Number.isInteger(categoryId) || categoryId <= 0 || !name || !Number.isFinite(price) || price < 0) {
        return res.status(400).json({ message: 'Valid category, name, and price are required.' });
      }

      const [result] = await db.query(
        `UPDATE menu_items
         SET category_id = ?, name = ?, description = ?, price = ?, image_url = ?, is_available = ?
         WHERE id = ?`,
        [categoryId, name, description, price, imageUrl, isAvailable, itemId]
      );

      if (result.affectedRows === 0) {
        return res.status(404).json({ message: 'Menu item not found.' });
      }

      return res.status(200).json({ message: 'Menu item updated.' });
    } catch (error) {
      console.error('Update menu item error:', error);
      return res.status(500).json({ message: error?.sqlMessage || 'Failed to update menu item.' });
    }
  }

  async function updateMenuItemPrice(req, res) {
    try {
      const itemId = Number(req.params.id);
      const price = Number(req.body.price);

      if (!Number.isInteger(itemId) || itemId <= 0 || !Number.isFinite(price) || price < 0) {
        return res.status(400).json({ message: 'Valid item ID and price are required.' });
      }

      const [result] = await db.query('UPDATE menu_items SET price = ? WHERE id = ?', [price, itemId]);
      if (result.affectedRows === 0) {
        return res.status(404).json({ message: 'Menu item not found.' });
      }

      return res.status(200).json({ message: 'Price updated.', id: itemId, price });
    } catch (error) {
      console.error('Update price error:', error);
      return res.status(500).json({ message: 'Failed to update price.' });
    }
  }

  async function updateMenuItemAvailability(req, res) {
    try {
      const itemId = Number(req.params.id);
      const isAvailable = req.body.is_available ? 1 : 0;

      if (!Number.isInteger(itemId) || itemId <= 0) {
        return res.status(400).json({ message: 'Invalid item ID.' });
      }

      const [result] = await db.query(
        'UPDATE menu_items SET is_available = ? WHERE id = ?',
        [isAvailable, itemId]
      );
      if (result.affectedRows === 0) {
        return res.status(404).json({ message: 'Menu item not found.' });
      }

      return res.status(200).json({
        message: 'Availability updated.',
        id: itemId,
        is_available: isAvailable
      });
    } catch (error) {
      console.error('Update availability error:', error);
      return res.status(500).json({ message: 'Failed to update availability.' });
    }
  }

  async function deleteMenuItem(req, res) {
    try {
      const itemId = Number(req.params.id);
      if (!Number.isInteger(itemId) || itemId <= 0) {
        return res.status(400).json({ message: 'Invalid item ID.' });
      }

      const [result] = await db.query('DELETE FROM menu_items WHERE id = ?', [itemId]);
      if (result.affectedRows === 0) {
        return res.status(404).json({ message: 'Menu item not found.' });
      }

      return res.status(200).json({ message: 'Menu item deleted.' });
    } catch (error) {
      console.error('Delete menu item error:', error);
      return res.status(500).json({ message: 'Failed to delete menu item.' });
    }
  }

  return {
    getCategories,
    createCategory,
    deleteCategory,
    getMenuItems,
    createMenuItem,
    updateMenuItem,
    updateMenuItemPrice,
    updateMenuItemAvailability,
    deleteMenuItem
  };
}

module.exports = createMenuController;