import 'dotenv/config';
import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';

import { logger } from './utils/logger.js';
import { prisma } from './utils/prisma.js';
import { redis } from './utils/redis.js';
import { setupSocketHandlers } from './services/socket.service.js';
import { startAllJobs } from './jobs/index.js';

// Routes
import authRoutes from './routes/auth.routes.js';
import tenantRoutes from './routes/tenant.routes.js';
import subscriberRoutes from './routes/subscriber.routes.js';
import packageRoutes from './routes/package.routes.js';
import invoiceRoutes from './routes/invoice.routes.js';
import paymentRoutes from './routes/payment.routes.js';
import mpesaRoutes from './routes/mpesa.routes.js';
import airtelRoutes from './routes/airtel.routes.js';
import mikrotikRoutes from './routes/mikrotik.routes.js';
import hotspotRoutes from './routes/hotspot.routes.js';
import reportRoutes from './routes/report.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import settingsRoutes from './routes/settings.routes.js';
import notificationRoutes from './routes/notification.routes.js';

const app = express();
const server = http.createServer(app);

// ─── Socket.io ──────────────────────────────────────────────────────────────
const io = new Server(server, {
  cors: {
    origin: process.env.FRONTEND_URL,
    credentials: true,
  },
});
setupSocketHandlers(io);
app.set('io', io);

// ─── Middleware ──────────────────────────────────────────────────────────────
app.use(helmet());
app.use(compression());
app.use(cors({
  origin: [process.env.FRONTEND_URL, /\.orbisbilling\.com$/],
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan('combined', { stream: { write: (msg) => logger.http(msg.trim()) } }));

// Rate limiting
const publicLimiter = rateLimit({ windowMs: 60_000, max: 100 });
const authLimiter = rateLimit({ windowMs: 15 * 60_000, max: 20, message: 'Too many login attempts' });

// ─── Routes ─────────────────────────────────────────────────────────────────
app.get('/health', (req, res) => res.json({ status: 'ok', timestamp: new Date() }));

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/tenant', tenantRoutes);
app.use('/api/subscribers', subscriberRoutes);
app.use('/api/packages', packageRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/mikrotik', mikrotikRoutes);
app.use('/api/hotspot', hotspotRoutes);

// Payment webhooks (no auth, validated by signature)
app.use('/webhook/mpesa', mpesaRoutes);
app.use('/webhook/airtel', airtelRoutes);

// ─── Error handler ───────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  logger.error(err.message, { stack: err.stack });
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal server error',
  });
});

// ─── Start ───────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 4000;
server.listen(PORT, async () => {
  logger.info(`Orbis API running on port ${PORT}`);
  await startAllJobs();
  logger.info('Background jobs started');
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('Shutting down...');
  await prisma.$disconnect();
  redis.disconnect();
  process.exit(0);
});
