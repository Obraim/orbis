import { Router } from 'express';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { prisma } from '../utils/prisma.js';
import { mikrotikService } from '../services/mikrotik.service.js';
import { smsService } from '../services/sms.service.js';
import { auditLog } from '../utils/audit.js';

const router = Router();
router.use(authenticate);

// GET /api/subscribers — list with filters
router.get('/', async (req, res) => {
  try {
    const { search, status, page = 1, limit = 20 } = req.query;
    const skip = (page - 1) * limit;
    const where = {
      tenant_id: req.tenantId,
      ...(status && { status }),
      ...(search && {
        OR: [
          { full_name: { contains: search, mode: 'insensitive' } },
          { phone: { contains: search } },
          { pppoe_username: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };

    const [subscribers, total] = await Promise.all([
      prisma.subscriber.findMany({
        where,
        include: { packages: { where: { status: 'ACTIVE' }, include: { package: true }, take: 1 } },
        orderBy: { created_at: 'desc' },
        skip: Number(skip),
        take: Number(limit),
      }),
      prisma.subscriber.count({ where }),
    ]);

    res.json({ success: true, data: subscribers, meta: { total, page: Number(page), limit: Number(limit) } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/subscribers/:id
router.get('/:id', async (req, res) => {
  try {
    const subscriber = await prisma.subscriber.findFirst({
      where: { id: req.params.id, tenant_id: req.tenantId },
      include: {
        packages: { include: { package: true }, orderBy: { created_at: 'desc' } },
        invoices: { orderBy: { created_at: 'desc' }, take: 10 },
        payments: { orderBy: { created_at: 'desc' }, take: 10 },
      },
    });
    if (!subscriber) return res.status(404).json({ success: false, message: 'Subscriber not found' });
    res.json({ success: true, data: subscriber });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/subscribers — create subscriber
router.post('/', requireRole('ADMIN', 'SUPPORT'), async (req, res) => {
  try {
    const { full_name, phone, email, id_number, pppoe_username, pppoe_password, static_ip, package_id, notes } = req.body;

    const subscriber = await prisma.subscriber.create({
      data: {
        tenant_id: req.tenantId,
        full_name, phone, email, id_number,
        pppoe_username, pppoe_password, static_ip, notes,
        status: 'ACTIVE',
      },
    });

    // Assign package if provided
    if (package_id) {
      const pkg = await prisma.package.findFirst({ where: { id: package_id, tenant_id: req.tenantId } });
      if (pkg) {
        const startDate = new Date();
        const endDate = new Date();
        const cycleMap = { DAILY: 1, WEEKLY: 7, MONTHLY: 30, QUARTERLY: 90, ANNUALLY: 365 };
        endDate.setDate(endDate.getDate() + (cycleMap[pkg.billing_cycle] || 30));

        await prisma.subscriberPackage.create({
          data: { subscriber_id: subscriber.id, package_id, start_date: startDate, end_date: endDate, status: 'ACTIVE' },
        });

        // Add PPPoE secret on MikroTik
        if (pkg.type === 'PPPOE' && pppoe_username) {
          const devices = await prisma.mikrotikDevice.findMany({
            where: { tenant_id: req.tenantId, status: 'ONLINE' },
          });
          for (const device of devices) {
            await mikrotikService.addPppoeSecret(subscriber, pkg, device).catch(() => {});
          }
        }
      }
    }

    await auditLog({ tenantId: req.tenantId, userId: req.user.id, action: 'CREATE', entity: 'Subscriber', entityId: subscriber.id, newValue: subscriber, ip: req.ip });
    res.status(201).json({ success: true, data: subscriber });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PATCH /api/subscribers/:id — update subscriber
router.patch('/:id', requireRole('ADMIN', 'SUPPORT'), async (req, res) => {
  try {
    const old = await prisma.subscriber.findFirst({ where: { id: req.params.id, tenant_id: req.tenantId } });
    if (!old) return res.status(404).json({ success: false, message: 'Not found' });

    const updated = await prisma.subscriber.update({ where: { id: req.params.id }, data: req.body });
    await auditLog({ tenantId: req.tenantId, userId: req.user.id, action: 'UPDATE', entity: 'Subscriber', entityId: updated.id, oldValue: old, newValue: updated, ip: req.ip });
    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/subscribers/:id/suspend
router.post('/:id/suspend', requireRole('ADMIN', 'SUPPORT'), async (req, res) => {
  try {
    const subscriber = await prisma.subscriber.findFirst({ where: { id: req.params.id, tenant_id: req.tenantId } });
    if (!subscriber) return res.status(404).json({ success: false, message: 'Not found' });

    await prisma.subscriber.update({ where: { id: subscriber.id }, data: { status: 'SUSPENDED' } });

    if (subscriber.pppoe_username) {
      await mikrotikService.disablePppoeSecret(subscriber, req.tenantId).catch(() => {});
    }

    await smsService.send({ tenant: req.user.tenant, to: subscriber.phone, type: 'ACCOUNT_SUSPENDED', data: { name: subscriber.full_name, amount: 0 }, subscriberId: subscriber.id });
    await auditLog({ tenantId: req.tenantId, userId: req.user.id, action: 'SUSPEND', entity: 'Subscriber', entityId: subscriber.id, ip: req.ip });

    res.json({ success: true, message: 'Subscriber suspended' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/subscribers/:id/reactivate
router.post('/:id/reactivate', requireRole('ADMIN', 'SUPPORT'), async (req, res) => {
  try {
    const subscriber = await prisma.subscriber.findFirst({ where: { id: req.params.id, tenant_id: req.tenantId } });
    if (!subscriber) return res.status(404).json({ success: false, message: 'Not found' });

    await prisma.subscriber.update({ where: { id: subscriber.id }, data: { status: 'ACTIVE' } });

    if (subscriber.pppoe_username) {
      await mikrotikService.enablePppoeSecret(subscriber, req.tenantId).catch(() => {});
    }

    await smsService.send({ tenant: req.user.tenant, to: subscriber.phone, type: 'ACCOUNT_REACTIVATED', data: { name: subscriber.full_name }, subscriberId: subscriber.id });
    await auditLog({ tenantId: req.tenantId, userId: req.user.id, action: 'REACTIVATE', entity: 'Subscriber', entityId: subscriber.id, ip: req.ip });

    res.json({ success: true, message: 'Subscriber reactivated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/subscribers/:id/sms — send manual SMS
router.post('/:id/sms', requireRole('ADMIN', 'SUPPORT'), async (req, res) => {
  try {
    const { message } = req.body;
    const subscriber = await prisma.subscriber.findFirst({ where: { id: req.params.id, tenant_id: req.tenantId } });
    if (!subscriber) return res.status(404).json({ success: false, message: 'Not found' });

    await smsService.send({ tenant: req.user.tenant, to: subscriber.phone, type: 'GENERAL', data: { message }, subscriberId: subscriber.id });
    res.json({ success: true, message: 'SMS sent' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
