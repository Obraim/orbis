import { Router } from 'express';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { prisma } from '../utils/prisma.js';
import { auditLog } from '../utils/audit.js';
const router = Router();
router.use(authenticate);

router.get('/', async (req, res) => {
  const { method, status, page = 1, limit = 20 } = req.query;
  const skip = (page - 1) * limit;
  const where = {
    tenant_id: req.tenantId,
    ...(method && { method }),
    ...(status && { status }),
  };
  const [payments, total] = await Promise.all([
    prisma.payment.findMany({ where, include: { subscriber: { select: { id: true, full_name: true, phone: true } }, invoice: true }, orderBy: { created_at: 'desc' }, skip: Number(skip), take: Number(limit) }),
    prisma.payment.count({ where }),
  ]);
  res.json({ success: true, data: payments, meta: { total, page: Number(page), limit: Number(limit) } });
});

// Record manual payment (cash/bank)
router.post('/manual', requireRole('ADMIN', 'FINANCE'), async (req, res) => {
  try {
    const { subscriber_id, invoice_id, amount, method, reference, notes } = req.body;
    const subscriber = await prisma.subscriber.findFirst({ where: { id: subscriber_id, tenant_id: req.tenantId } });
    if (!subscriber) return res.status(404).json({ success: false, message: 'Subscriber not found' });

    const payment = await prisma.payment.create({
      data: { tenant_id: req.tenantId, subscriber_id, invoice_id: invoice_id || null, amount, method: method || 'CASH', reference, status: 'COMPLETED', paid_at: new Date() },
    });

    await prisma.subscriber.update({ where: { id: subscriber_id }, data: { balance: { increment: amount } } });

    if (invoice_id) {
      await prisma.invoice.update({ where: { id: invoice_id }, data: { status: 'PAID' } });
    }

    if (subscriber.status === 'SUSPENDED') {
      await prisma.subscriber.update({ where: { id: subscriber_id }, data: { status: 'ACTIVE' } });
      const { mikrotikService } = await import('../services/mikrotik.service.js');
      await mikrotikService.enablePppoeSecret(subscriber, req.tenantId).catch(() => {});
    }

    await auditLog({ tenantId: req.tenantId, userId: req.user.id, action: 'PAYMENT', entity: 'Payment', entityId: payment.id, newValue: payment, ip: req.ip });
    res.status(201).json({ success: true, data: payment });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
