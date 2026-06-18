import { Queue, Worker, QueueScheduler } from 'bullmq';
import { redis } from '../utils/redis.js';
import { prisma } from '../utils/prisma.js';
import { smsService } from '../services/sms.service.js';
import { mikrotikService } from '../services/mikrotik.service.js';
import { generateInvoicePdf } from '../services/pdf.service.js';
import { logger } from '../utils/logger.js';

const connection = redis;

// ─── Queues ─────────────────────────────────────────────────────────────────
export const invoiceQueue = new Queue('invoice', { connection });
export const suspendQueue = new Queue('suspend', { connection });
export const smsQueue = new Queue('sms', { connection });
export const pdfQueue = new Queue('pdf', { connection });
export const bandwidthQueue = new Queue('bandwidth', { connection });

// ─── Workers ────────────────────────────────────────────────────────────────

// 1. Daily invoice generation
new Worker('invoice', async (job) => {
  const { tenantId } = job.data;
  logger.info(`Generating invoices for tenant ${tenantId}`);

  const today = new Date();
  const expiring = await prisma.subscriberPackage.findMany({
    where: {
      subscriber: { tenant_id: tenantId, status: 'ACTIVE' },
      end_date: { lte: new Date(today.setDate(today.getDate() + 1)) },
      status: 'ACTIVE',
    },
    include: { subscriber: { include: { tenant: true } }, package: true },
  });

  for (const sp of expiring) {
    // Check if invoice already exists
    const exists = await prisma.invoice.findFirst({
      where: {
        subscriber_id: sp.subscriber_id,
        status: { in: ['PENDING', 'OVERDUE'] },
        created_at: { gte: new Date(new Date().setDate(new Date().getDate() - 1)) },
      },
    });
    if (exists) continue;

    const count = await prisma.invoice.count({ where: { tenant_id: tenantId } });
    const invoiceNumber = `INV-${String(count + 1).padStart(6, '0')}`;

    const invoice = await prisma.invoice.create({
      data: {
        tenant_id: tenantId,
        subscriber_id: sp.subscriber_id,
        invoice_number: invoiceNumber,
        amount: sp.package.price,
        due_date: new Date(sp.end_date),
        status: 'PENDING',
      },
    });

    // Queue PDF generation
    await pdfQueue.add('generate-pdf', { invoiceId: invoice.id });

    // Queue SMS notification
    await smsQueue.add('send-sms', {
      tenantId,
      subscriberId: sp.subscriber_id,
      phone: sp.subscriber.phone,
      type: 'INVOICE_GENERATED',
      data: {
        name: sp.subscriber.full_name,
        invoiceNo: invoiceNumber,
        amount: sp.package.price,
        dueDate: invoice.due_date.toLocaleDateString('en-KE'),
      },
    });
  }
}, { connection });

// 2. Overdue check & auto-suspension
new Worker('suspend', async (job) => {
  const { tenantId } = job.data;
  logger.info(`Running overdue check for tenant ${tenantId}`);

  const overdue = await prisma.invoice.findMany({
    where: {
      tenant_id: tenantId,
      status: 'PENDING',
      due_date: { lt: new Date() },
    },
    include: { subscriber: { include: { tenant: true } } },
  });

  for (const invoice of overdue) {
    await prisma.invoice.update({ where: { id: invoice.id }, data: { status: 'OVERDUE' } });

    if (invoice.subscriber.status !== 'SUSPENDED') {
      await prisma.subscriber.update({
        where: { id: invoice.subscriber_id },
        data: { status: 'SUSPENDED' },
      });

      // Disable on MikroTik
      if (invoice.subscriber.pppoe_username) {
        await mikrotikService.disablePppoeSecret(invoice.subscriber, tenantId).catch((e) =>
          logger.error('MikroTik suspend failed', { err: e.message })
        );
      }

      // SMS
      await smsQueue.add('send-sms', {
        tenantId,
        subscriberId: invoice.subscriber_id,
        phone: invoice.subscriber.phone,
        type: 'ACCOUNT_SUSPENDED',
        data: { name: invoice.subscriber.full_name, amount: invoice.amount },
      });
    }
  }
}, { connection });

// 3. SMS worker
new Worker('sms', async (job) => {
  const { tenantId, subscriberId, phone, type, data } = job.data;
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) return;
  await smsService.send({ tenant, to: phone, type, data, subscriberId });
}, { connection, concurrency: 5 });

// 4. PDF generation worker
new Worker('pdf', async (job) => {
  const { invoiceId } = job.data;
  await generateInvoicePdf(invoiceId);
}, { connection });

// 5. Bandwidth sync (every 5 mins)
new Worker('bandwidth', async (job) => {
  const { tenantId } = job.data;
  const devices = await prisma.mikrotikDevice.findMany({
    where: { tenant_id: tenantId, status: 'ONLINE' },
  });

  for (const device of devices) {
    try {
      const stats = await mikrotikService.getInterfaceStats(device);
      // Emit to connected clients via Socket.io
      // (io instance accessed via global or redis pub/sub)
      await redis.publish(`bandwidth:${tenantId}:${device.id}`, JSON.stringify(stats));
      await prisma.mikrotikDevice.update({
        where: { id: device.id },
        data: { status: 'ONLINE', last_seen: new Date() },
      });
    } catch {
      await prisma.mikrotikDevice.update({
        where: { id: device.id },
        data: { status: 'OFFLINE' },
      });
    }
  }
}, { connection });

// ─── Start recurring schedules ───────────────────────────────────────────────
export async function startAllJobs() {
  const tenants = await prisma.tenant.findMany({ where: { status: 'ACTIVE' } });

  for (const tenant of tenants) {
    // Daily invoice job — 6:00 AM EAT
    await invoiceQueue.add(
      'daily-invoice',
      { tenantId: tenant.id },
      { repeat: { cron: '0 6 * * *', tz: 'Africa/Nairobi' } }
    );

    // Overdue check — 9:00 AM EAT
    await suspendQueue.add(
      'overdue-check',
      { tenantId: tenant.id },
      { repeat: { cron: '0 9 * * *', tz: 'Africa/Nairobi' } }
    );

    // Bandwidth sync — every 5 minutes
    await bandwidthQueue.add(
      'bandwidth-sync',
      { tenantId: tenant.id },
      { repeat: { cron: '*/5 * * * *' } }
    );
  }

  logger.info(`Jobs scheduled for ${tenants.length} tenant(s)`);
}
