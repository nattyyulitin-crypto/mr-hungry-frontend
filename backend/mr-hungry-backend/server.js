require('dotenv').config();
const express = require('express');
const cors = require('cors');

const db = require('./db');

const createAuditLogService = require('./services/auditLog.service');
const createOrderItemsService = require('./services/orderItems.service');
const createEmailService = require('./services/email.service');

const createAuthController = require('./controllers/authController');
const createPasswordResetController = require('./controllers/passwordResetController');
const createUserController = require('./controllers/userController');
const createMenuController = require('./controllers/menuController');
const createOrderController = require('./controllers/orderController');
const createSalesController = require('./controllers/salesController');

const createAuthRoutes = require('./routes/auth.routes');
const createUserRoutes = require('./routes/user.routes');
const createMenuRoutes = require('./routes/menu.routes');
const createOrderRoutes = require('./routes/order.routes');
const createSalesRoutes = require('./routes/sales.routes');

const app = express();
const PORT = process.env.PORT || 5000;

// FRONTEND_URL can hold several addresses, separated by commas
const allowedOrigins = [
  ...(process.env.FRONTEND_URL || '').split(',').map((url) => url.trim()).filter(Boolean),
  'http://localhost:4200'
];

app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: '10mb' }));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

const auditLogService = createAuditLogService(db);
const orderItemsService = createOrderItemsService(db);
const emailService = createEmailService();

const authController = createAuthController(db, auditLogService);
const passwordResetController = createPasswordResetController(db, emailService, auditLogService);
const userController = createUserController(db);
const menuController = createMenuController(db);
const orderController = createOrderController(db, auditLogService, orderItemsService);
const salesController = createSalesController(db);

app.use(createAuthRoutes(authController, passwordResetController));
app.use(createUserRoutes(userController));
app.use(createMenuRoutes(menuController));
app.use(createOrderRoutes(orderController));
app.use(createSalesRoutes(salesController));

Promise.all([auditLogService.ensureLogTables(), passwordResetController.ensureTable()])
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });