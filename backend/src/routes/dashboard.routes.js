import { Router } from 'express';
import { authenticate } from '../middlewares/auth.middleware.js';
import { prisma } from '../utils/prisma.js';

const router = Router();
router.use(authenticate);

// GET /api/dashboard — main KPIs + recent data
router.get('/', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0);

    const [
      totalSubscribers,
      activeSubscribers,
      suspendedSubscribers,
      overdueInvoices,
      revenueThisMonth,
      revenueLastMonth,
      recentPayments,
      recentSubscribers,
      deviceStatuses,
      expiringToday,
    ] = await Promise.all([
      prisma.subscriber.count({ where: { tenant_id: tenantId } }),
      prisma.subscriber.count({ where: { tenant_id: tenantId, status: 'ACTIVE' } }),
      prisma.subscriber.count({ where: { tenant_id: tenantId, status: 'SUSPENDED' } }),
      prisma.invoice.findMany({
        where: { tenant_id: tenantId, status: 'OVERDUE' },
        include: { subscriber: true },
      }),
      prisma.payment.aggregate({
        where: { tenant_id: tenantId, status: 'COMPLETED', paid_at: { gte: startOfMonth } },
        _sum: { amount: true },
      }),
      prisma.payment.aggregate({
        where: { tenant_id: tenantId, status: 'COMPLETED', paid_at: { gte: startOfLastMonth, lte: endOfLastMonth } },
        _sum: { amount: true },
      }),
      prisma.payment.findMany({
        where: { tenant_id: tenantId },
        include: { subscriber: true },
        orderBy: { created_at: 'desc' },
        take: 10,
      }),
      prisma.subscriber.findMany({
        where: { tenant_id: tenantId },
        orderBy: { created_at: 'desc' },
        take: 5,
        include: { packages: { where: { status: 'ACTIVE' }, include: { package: true }, take: 1 } },
      }),
      prisma.mikrotikDevice.findMany({
        where: { tenant_id: tenantId },
        select: { id: true, name: true, status: true, location: true, last_seen: true },
      }),
      prisma.subscriberPackage.findMany({
        where: {
          subscriber: { tenant_id: tenantId },
          end_date: { gte: new Date(now.setHours(0,0,0,0)), lte: new Date(now.setHours(23,59,59,999)) },
          status: 'ACTIVE',
        },
        include: { subscriber: true, package: true },
      }),
    ]);

    // Revenue trend — last 6 months
    const revenueTrend = await getRevenueTrend(tenantId, 6);

    // Subscriber growth — last 6 months
    const subscriberGrowth = await getSubscriberGrowth(tenantId, 6);

    const overdueTotal = overdueInvoices.reduce((sum, i) => sum + i.amount, 0);
    const revenueCurrent = revenueThisMonth._sum.amount || 0;
    const revenuePrev = revenueLastMonth._sum.amount || 0;
    const revenueChange = revenuePrev ? ((revenueCurrent - revenuePrev) / revenuePrev) * 100 : 0;

    res.json({
      success: true,
      data: {
        kpis: {
          totalSubscribers,
          activeSubscribers,
          suspendedSubscribers,
          overdueCount: overdueInvoices.length,
          overdueTotal,
          revenueThisMonth: revenueCurrent,
          revenueLastMonth: revenuePrev,
          revenueChange: Math.round(revenueChange),
          devicesOnline: deviceStatuses.filter((d) => d.status === 'ONLINE').length,
          devicesTotal: deviceStatuses.length,
        },
        charts: { revenueTrend, subscriberGrowth },
        recentPayments,
        recentSubscribers,
        devices: deviceStatuses,
        expiringToday,
        overdueInvoices: overdueInvoices.slice(0, 5),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

async function getRevenueTrend(tenantId, months) {
  const results = [];
  for (let i = months - 1; i >= 0; i--) {
    const date = new Date();
    const start = new Date(date.getFullYear(), date.getMonth() - i, 1);
    const end = new Date(date.getFullYear(), date.getMonth() - i + 1, 0);
    const agg = await prisma.payment.aggregate({
      where: { tenant_id: tenantId, status: 'COMPLETED', paid_at: { gte: start, lte: end } },
      _sum: { amount: true },
    });
    results.push({
      month: start.toLocaleString('en-KE', { month: 'short' }),
      revenue: agg._sum.amount || 0,
    });
  }
  return results;
}

async function getSubscriberGrowth(tenantId, months) {
  const results = [];
  for (let i = months - 1; i >= 0; i--) {
    const date = new Date();
    const start = new Date(date.getFullYear(), date.getMonth() - i, 1);
    const end = new Date(date.getFullYear(), date.getMonth() - i + 1, 0);
    const count = await prisma.subscriber.count({
      where: { tenant_id: tenantId, created_at: { gte: start, lte: end } },
    });
    results.push({ month: start.toLocaleString('en-KE', { month: 'short' }), subscribers: count });
  }
  return results;
}

export default router;
