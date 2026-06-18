import { Router } from 'express';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { prisma } from '../utils/prisma.js';
import { mikrotikService } from '../services/mikrotik.service.js';
import { encrypt } from '../utils/crypto.js';

// ── mikrotik.routes.js export ──────────────────────────────────────────────
export const mikrotikRouter = (() => {
  const router = Router();
  router.use(authenticate);

  router.get('/', async (req, res) => {
    const devices = await prisma.mikrotikDevice.findMany({ where: { tenant_id: req.tenantId }, orderBy: { created_at: 'desc' } });
    res.json({ success: true, data: devices });
  });

  router.post('/', requireRole('ADMIN'), async (req, res) => {
    try {
      const { name, ip_address, port, username, password, model, location } = req.body;
      const device = await prisma.mikrotikDevice.create({
        data: { tenant_id: req.tenantId, name, ip_address, port: port || 8728, username, password: encrypt(password), model, location },
      });
      res.status(201).json({ success: true, data: device });
    } catch (err) { res.status(500).json({ success: false, message: err.message }); }
  });

  router.post('/:id/test', async (req, res) => {
    try {
      const result = await mikrotikService.testConnection(req.params.id, req.tenantId);
      res.json({ success: true, data: result });
    } catch (err) { res.status(400).json({ success: false, message: err.message }); }
  });

  router.get('/:id/sessions', async (req, res) => {
    try {
      const device = await prisma.mikrotikDevice.findFirst({ where: { id: req.params.id, tenant_id: req.tenantId } });
      if (!device) return res.status(404).json({ success: false, message: 'Device not found' });
      const sessions = await mikrotikService.getActivePppoeSessions(device);
      res.json({ success: true, data: sessions });
    } catch (err) { res.status(500).json({ success: false, message: err.message }); }
  });

  router.get('/:id/hotspot-sessions', async (req, res) => {
    try {
      const device = await prisma.mikrotikDevice.findFirst({ where: { id: req.params.id, tenant_id: req.tenantId } });
      if (!device) return res.status(404).json({ success: false, message: 'Device not found' });
      const sessions = await mikrotikService.getActiveHotspotSessions(device);
      res.json({ success: true, data: sessions });
    } catch (err) { res.status(500).json({ success: false, message: err.message }); }
  });

  router.delete('/:id', requireRole('ADMIN'), async (req, res) => {
    await prisma.mikrotikDevice.deleteMany({ where: { id: req.params.id, tenant_id: req.tenantId } });
    res.json({ success: true, message: 'Device removed' });
  });

  return router;
})();

// ── hotspot.routes.js export ───────────────────────────────────────────────
export const hotspotRouter = (() => {
  const router = Router();
  router.use(authenticate);

  const genCode = () => Math.random().toString(36).slice(2, 10).toUpperCase();

  router.get('/vouchers', async (req, res) => {
    const vouchers = await prisma.hotspotVoucher.findMany({
      where: { tenant_id: req.tenantId },
      include: { package: true, device: true },
      orderBy: { created_at: 'desc' },
      take: 100,
    });
    res.json({ success: true, data: vouchers });
  });

  router.post('/vouchers/generate', requireRole('ADMIN', 'SUPPORT'), async (req, res) => {
    try {
      const { device_id, package_id, quantity = 1 } = req.body;
      const [device, pkg] = await Promise.all([
        prisma.mikrotikDevice.findFirst({ where: { id: device_id, tenant_id: req.tenantId } }),
        prisma.package.findFirst({ where: { id: package_id, tenant_id: req.tenantId } }),
      ]);
      if (!device || !pkg) return res.status(404).json({ success: false, message: 'Device or package not found' });

      const vouchers = await Promise.all(
        Array.from({ length: Math.min(quantity, 500) }).map(() =>
          prisma.hotspotVoucher.create({
            data: { tenant_id: req.tenantId, device_id, package_id, code: genCode(), duration_hours: pkg.billing_cycle === 'DAILY' ? 24 : 720, price: pkg.price, status: 'UNUSED' },
          })
        )
      );
      res.status(201).json({ success: true, data: vouchers });
    } catch (err) { res.status(500).json({ success: false, message: err.message }); }
  });

  router.post('/vouchers/:code/redeem', async (req, res) => {
    try {
      const voucher = await prisma.hotspotVoucher.findFirst({
        where: { code: req.params.code, tenant_id: req.tenantId, status: 'UNUSED' },
        include: { device: true, package: true },
      });
      if (!voucher) return res.status(404).json({ success: false, message: 'Invalid or used voucher' });

      const expiresAt = new Date(Date.now() + voucher.duration_hours * 3600 * 1000);
      await prisma.hotspotVoucher.update({ where: { id: voucher.id }, data: { status: 'ACTIVE', used_at: new Date(), expires_at: expiresAt } });

      await mikrotikService.addHotspotUser(voucher.device, {
        username: voucher.code,
        password: voucher.code,
        profile: voucher.package.name,
        comment: `Orbis:${voucher.id}`,
      });

      res.json({ success: true, data: { voucher, expires_at: expiresAt } });
    } catch (err) { res.status(500).json({ success: false, message: err.message }); }
  });

  return router;
})();

// ── report.routes.js export ────────────────────────────────────────────────
export const reportRouter = (() => {
  const router = Router();
  router.use(authenticate);

  router.get('/revenue', async (req, res) => {
    const { from, to } = req.query;
    const where = {
      tenant_id: req.tenantId,
      status: 'COMPLETED',
      ...(from && to && { paid_at: { gte: new Date(from), lte: new Date(to) } }),
    };
    const [payments, byMethod] = await Promise.all([
      prisma.payment.findMany({ where, include: { subscriber: { select: { full_name: true } } }, orderBy: { paid_at: 'desc' } }),
      prisma.payment.groupBy({ by: ['method'], where, _sum: { amount: true }, _count: true }),
    ]);
    const total = payments.reduce((s, p) => s + p.amount, 0);
    res.json({ success: true, data: { payments, byMethod, total } });
  });

  router.get('/subscribers', async (req, res) => {
    const { from, to } = req.query;
    const [total, active, suspended, terminated, newThisPeriod] = await Promise.all([
      prisma.subscriber.count({ where: { tenant_id: req.tenantId } }),
      prisma.subscriber.count({ where: { tenant_id: req.tenantId, status: 'ACTIVE' } }),
      prisma.subscriber.count({ where: { tenant_id: req.tenantId, status: 'SUSPENDED' } }),
      prisma.subscriber.count({ where: { tenant_id: req.tenantId, status: 'TERMINATED' } }),
      prisma.subscriber.count({ where: { tenant_id: req.tenantId, ...(from && to && { created_at: { gte: new Date(from), lte: new Date(to) } }) } }),
    ]);
    res.json({ success: true, data: { total, active, suspended, terminated, newThisPeriod } });
  });

  return router;
})();

// ── settings.routes.js export ──────────────────────────────────────────────
export const settingsRouter = (() => {
  const router = Router();
  router.use(authenticate);

  router.get('/', async (req, res) => {
    const tenant = await prisma.tenant.findUnique({ where: { id: req.tenantId } });
    const { mpesa_consumer_key, mpesa_consumer_secret, mpesa_passkey, airtel_client_secret, at_api_key, smtp_pass, ...safe } = tenant;
    res.json({ success: true, data: safe });
  });

  router.patch('/profile', requireRole('ADMIN'), async (req, res) => {
    const { name, phone, email, address, logo_url, primary_color } = req.body;
    const updated = await prisma.tenant.update({ where: { id: req.tenantId }, data: { name, phone, email, address, logo_url, primary_color } });
    res.json({ success: true, data: updated });
  });

  router.patch('/mpesa', requireRole('ADMIN'), async (req, res) => {
    const { mpesa_shortcode, mpesa_consumer_key, mpesa_consumer_secret, mpesa_passkey } = req.body;
    await prisma.tenant.update({
      where: { id: req.tenantId },
      data: { mpesa_shortcode: encrypt(mpesa_shortcode), mpesa_consumer_key: encrypt(mpesa_consumer_key), mpesa_consumer_secret: encrypt(mpesa_consumer_secret), mpesa_passkey: encrypt(mpesa_passkey) },
    });
    res.json({ success: true, message: 'M-Pesa settings saved' });
  });

  router.patch('/sms', requireRole('ADMIN'), async (req, res) => {
    const { at_api_key, at_username, at_sender_id } = req.body;
    await prisma.tenant.update({ where: { id: req.tenantId }, data: { at_api_key, at_username, at_sender_id } });
    res.json({ success: true, message: 'SMS settings saved' });
  });

  // Staff management
  router.get('/staff', async (req, res) => {
    const staff = await prisma.user.findMany({ where: { tenant_id: req.tenantId }, select: { id: true, name: true, email: true, role: true, status: true, last_login: true, created_at: true } });
    res.json({ success: true, data: staff });
  });

  router.post('/staff', requireRole('ADMIN'), async (req, res) => {
    const { name, email, role, password } = req.body;
    const bcrypt = await import('bcryptjs');
    const password_hash = await bcrypt.default.hash(password, 12);
    const user = await prisma.user.create({ data: { tenant_id: req.tenantId, name, email, password_hash, role } });
    const { password_hash: _, ...safe } = user;
    res.status(201).json({ success: true, data: safe });
  });

  router.patch('/staff/:id', requireRole('ADMIN'), async (req, res) => {
    const { role, status } = req.body;
    const user = await prisma.user.findFirst({ where: { id: req.params.id, tenant_id: req.tenantId } });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    await prisma.user.update({ where: { id: user.id }, data: { role, status } });
    res.json({ success: true, message: 'Staff updated' });
  });

  return router;
})();

// ── notification.routes.js export ─────────────────────────────────────────
export const notificationRouter = (() => {
  const router = Router();
  router.use(authenticate);

  router.get('/', async (req, res) => {
    const { status, channel, page = 1, limit = 20 } = req.query;
    const skip = (page - 1) * limit;
    const where = { tenant_id: req.tenantId, ...(status && { status }), ...(channel && { channel }) };
    const [notifications, total] = await Promise.all([
      prisma.notification.findMany({ where, include: { subscriber: { select: { id: true, full_name: true } } }, orderBy: { created_at: 'desc' }, skip: Number(skip), take: Number(limit) }),
      prisma.notification.count({ where }),
    ]);
    res.json({ success: true, data: notifications, meta: { total, page: Number(page), limit: Number(limit) } });
  });

  return router;
})();

// ── airtel.routes.js export ────────────────────────────────────────────────
export const airtelRouter = (() => {
  const router = Router();

  router.post('/callback', async (req, res) => {
    res.json({ status: 'SUCCESS' });
    // TODO: parse Airtel Money callback and reconcile payment
    // Similar flow to M-Pesa handleCallback
  });

  return router;
})();

// ── tenant.routes.js export ────────────────────────────────────────────────
export const tenantRouter = (() => {
  const router = Router();
  router.use(authenticate);

  router.get('/audit-logs', requireRole('ADMIN'), async (req, res) => {
    const logs = await prisma.auditLog.findMany({
      where: { tenant_id: req.tenantId },
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: { created_at: 'desc' },
      take: 200,
    });
    res.json({ success: true, data: logs });
  });

  return router;
})();
