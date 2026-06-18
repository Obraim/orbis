import { Router } from 'express';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { prisma } from '../utils/prisma.js';
import { pdfQueue } from '../jobs/index.js';
import { auditLog } from '../utils/audit.js';

const router = Router();
router.use(authenticate);

// GET /api/invoices
router.get('/', async (req, res) => {
  try {
    const { status, search, page = 1, limit = 20 } = req.query;
    const skip = (page - 1) * limit;
    const where = {
      tenant_id: req.tenantId,
      ...(status && { status }),
      ...(search && {
        OR: [
          { invoice_number: { contains: search, mode: 'insensitive' } },
          { subscriber: { full_name: { contains: search, mode: 'insensitive' } } },
        ],
      }),
    };

    const [invoices, total] = await Promise.all([
      prisma.invoice.findMany({
        where,
        include: { subscriber: { select: { id: true, full_name: true, phone: true } } },
        orderBy: { created_at: 'desc' },
        skip: Number(skip),
        take: Number(limit),
      }),
      prisma.invoice.count({ where }),
    ]);

    res.json({ success: true, data: invoices, meta: { total, page: Number(page), limit: Number(limit) } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/invoices/:id
router.get('/:id', async (req, res) => {
  try {
    const invoice = await prisma.invoice.findFirst({
      where: { id: req.params.id, tenant_id: req.tenantId },
      include: { subscriber: true, payments: true },
    });
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });
    res.json({ success: true, data: invoice });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/invoices — manual invoice creation
router.post('/', requireRole('ADMIN', 'FINANCE'), async (req, res) => {
  try {
    const { subscriber_id, amount, due_date, notes } = req.body;

    const subscriber = await prisma.subscriber.findFirst({ where: { id: subscriber_id, tenant_id: req.tenantId } });
    if (!subscriber) return res.status(404).json({ success: false, message: 'Subscriber not found' });

    const count = await prisma.invoice.count({ where: { tenant_id: req.tenantId } });
    const invoice_number = `INV-${String(count + 1).padStart(6, '0')}`;

    const invoice = await prisma.invoice.create({
      data: { tenant_id: req.tenantId, subscriber_id, invoice_number, amount, due_date: new Date(due_date), notes, status: 'PENDING' },
    });

    await pdfQueue.add('generate-pdf', { invoiceId: invoice.id });
    await auditLog({ tenantId: req.tenantId, userId: req.user.id, action: 'CREATE', entity: 'Invoice', entityId: invoice.id, newValue: invoice, ip: req.ip });

    res.status(201).json({ success: true, data: invoice });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/invoices/bulk-generate — generate for all active subscribers
router.post('/bulk-generate', requireRole('ADMIN', 'FINANCE'), async (req, res) => {
  try {
    const activePackages = await prisma.subscriberPackage.findMany({
      where: { subscriber: { tenant_id: req.tenantId, status: 'ACTIVE' }, status: 'ACTIVE' },
      include: { subscriber: true, package: true },
    });

    let created = 0;
    for (const sp of activePackages) {
      const count = await prisma.invoice.count({ where: { tenant_id: req.tenantId } });
      const invoice_number = `INV-${String(count + 1).padStart(6, '0')}`;
      const due_date = new Date(sp.end_date);

      const invoice = await prisma.invoice.create({
        data: { tenant_id: req.tenantId, subscriber_id: sp.subscriber_id, invoice_number, amount: sp.package.price, due_date, status: 'PENDING' },
      });
      await pdfQueue.add('generate-pdf', { invoiceId: invoice.id });
      created++;
    }

    res.json({ success: true, message: `${created} invoices generated` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PATCH /api/invoices/:id/cancel
router.patch('/:id/cancel', requireRole('ADMIN', 'FINANCE'), async (req, res) => {
  try {
    const invoice = await prisma.invoice.findFirst({ where: { id: req.params.id, tenant_id: req.tenantId } });
    if (!invoice) return res.status(404).json({ success: false, message: 'Not found' });
    const updated = await prisma.invoice.update({ where: { id: invoice.id }, data: { status: 'CANCELLED' } });
    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
