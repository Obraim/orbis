import { Router } from 'express';
import { mpesaService } from '../services/mpesa.service.js';
import { prisma } from '../utils/prisma.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { logger } from '../utils/logger.js';

const router = Router();

// POST /webhook/mpesa/stk-callback — Safaricom STK Push callback
router.post('/stk-callback', async (req, res) => {
  try {
    logger.info('M-Pesa STK callback received', req.body);

    // Safaricom needs a fast 200 response
    res.json({ ResultCode: 0, ResultDesc: 'Accepted' });

    // Process async
    const tenantId = req.query.tenantId;
    if (tenantId) {
      await mpesaService.handleCallback(req.body, tenantId);
    }
  } catch (err) {
    logger.error('STK callback error', { err: err.message });
  }
});

// POST /webhook/mpesa/c2b-validation — C2B validation
router.post('/c2b-validation', async (req, res) => {
  res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
});

// POST /webhook/mpesa/c2b-confirmation — C2B confirmation
router.post('/c2b-confirmation', async (req, res) => {
  try {
    res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
    logger.info('M-Pesa C2B confirmation', req.body);
    const tenantId = req.query.tenantId;
    if (tenantId) await mpesaService.handleCallback(req.body, tenantId);
  } catch (err) {
    logger.error('C2B confirmation error', { err: err.message });
  }
});

// POST /api/mpesa/stk-push — trigger STK Push from admin or customer portal
router.post('/stk-push', authenticate, async (req, res) => {
  try {
    const { subscriberId, amount, phone } = req.body;
    const tenant = req.user.tenant;

    const subscriber = await prisma.subscriber.findFirst({
      where: { id: subscriberId, tenant_id: req.tenantId },
    });
    if (!subscriber) return res.status(404).json({ success: false, message: 'Subscriber not found' });

    const result = await mpesaService.stkPush({
      tenant,
      phone: phone || subscriber.phone,
      amount,
      accountRef: subscriber.pppoe_username || subscriber.phone,
      description: 'Orbis ISP Payment',
    });

    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
