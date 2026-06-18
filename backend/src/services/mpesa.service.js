import axios from 'axios';
import { redis } from '../utils/redis.js';
import { decrypt } from '../utils/crypto.js';
import { prisma } from '../utils/prisma.js';
import { logger } from '../utils/logger.js';
import { smsService } from './sms.service.js';

const BASE_URL = process.env.MPESA_ENV === 'production'
  ? 'https://api.safaricom.co.ke'
  : 'https://sandbox.safaricom.co.ke';

class MpesaService {
  // ── Get OAuth token (cached in Redis 55 mins) ──────────────────────────
  async getToken(tenant) {
    const cacheKey = `mpesa_token:${tenant.id}`;
    const cached = await redis.get(cacheKey);
    if (cached) return cached;

    const consumerKey = decrypt(tenant.mpesa_consumer_key);
    const consumerSecret = decrypt(tenant.mpesa_consumer_secret);
    const credentials = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');

    const { data } = await axios.get(
      `${BASE_URL}/oauth/v1/generate?grant_type=client_credentials`,
      { headers: { Authorization: `Basic ${credentials}` } }
    );

    await redis.setex(cacheKey, 3300, data.access_token);
    return data.access_token;
  }

  // ── Generate password for STK Push ────────────────────────────────────
  getPassword(shortcode, passkey) {
    const timestamp = new Date().toISOString().replace(/[-T:.Z]/g, '').slice(0, 14);
    const raw = `${shortcode}${passkey}${timestamp}`;
    return {
      password: Buffer.from(raw).toString('base64'),
      timestamp,
    };
  }

  // ── STK Push (Lipa Na M-Pesa Online) ──────────────────────────────────
  async stkPush({ tenant, phone, amount, accountRef, description }) {
    const token = await this.getToken(tenant);
    const shortcode = decrypt(tenant.mpesa_shortcode);
    const passkey = decrypt(tenant.mpesa_passkey);
    const { password, timestamp } = this.getPassword(shortcode, passkey);
    const callbackUrl = `${process.env.APP_URL}/webhook/mpesa/stk-callback`;

    const formattedPhone = this.formatPhone(phone);

    const payload = {
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: 'CustomerPayBillOnline',
      Amount: Math.ceil(amount),
      PartyA: formattedPhone,
      PartyB: shortcode,
      PhoneNumber: formattedPhone,
      CallBackURL: callbackUrl,
      AccountReference: accountRef,
      TransactionDesc: description || 'Orbis ISP Payment',
    };

    const { data } = await axios.post(
      `${BASE_URL}/mpesa/stkpush/v1/processrequest`,
      payload,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    logger.info('STK Push initiated', { phone, amount, checkoutId: data.CheckoutRequestID });
    return data;
  }

  // ── Query STK Push status ──────────────────────────────────────────────
  async stkQuery({ tenant, checkoutRequestId }) {
    const token = await this.getToken(tenant);
    const shortcode = decrypt(tenant.mpesa_shortcode);
    const passkey = decrypt(tenant.mpesa_passkey);
    const { password, timestamp } = this.getPassword(shortcode, passkey);

    const { data } = await axios.post(
      `${BASE_URL}/mpesa/stkpushquery/v1/query`,
      { BusinessShortCode: shortcode, Password: password, Timestamp: timestamp, CheckoutRequestID: checkoutRequestId },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return data;
  }

  // ── Handle C2B / STK Push callback ────────────────────────────────────
  async handleCallback(body, tenantId) {
    const stkCallback = body?.Body?.stkCallback;
    if (!stkCallback) return;

    const { ResultCode, ResultDesc, CallbackMetadata, CheckoutRequestID } = stkCallback;

    if (ResultCode !== 0) {
      logger.warn('STK Push failed', { ResultCode, ResultDesc, CheckoutRequestID });
      return;
    }

    const meta = CallbackMetadata?.Item || [];
    const get = (name) => meta.find((i) => i.Name === name)?.Value;

    const mpesaReceipt = get('MpesaReceiptNumber');
    const amount = get('Amount');
    const phone = String(get('PhoneNumber'));
    const transTime = get('TransactionDate');

    // Find subscriber by phone
    const subscriber = await prisma.subscriber.findFirst({
      where: { tenant_id: tenantId, phone: { contains: phone.slice(-9) } },
      include: { tenant: true },
    });

    if (!subscriber) {
      logger.warn('M-Pesa payment: subscriber not found', { phone, mpesaReceipt });
      return;
    }

    // Record payment
    const payment = await prisma.payment.create({
      data: {
        tenant_id: tenantId,
        subscriber_id: subscriber.id,
        amount,
        method: 'MPESA',
        reference: CheckoutRequestID,
        mpesa_receipt: mpesaReceipt,
        mpesa_phone: phone,
        status: 'COMPLETED',
        paid_at: new Date(),
      },
    });

    // Credit subscriber balance
    await prisma.subscriber.update({
      where: { id: subscriber.id },
      data: { balance: { increment: amount } },
    });

    // Try to reconcile with oldest pending invoice
    const invoice = await prisma.invoice.findFirst({
      where: { subscriber_id: subscriber.id, status: { in: ['PENDING', 'OVERDUE'] } },
      orderBy: { created_at: 'asc' },
    });

    if (invoice && amount >= invoice.amount) {
      await prisma.invoice.update({
        where: { id: invoice.id },
        data: { status: 'PAID' },
      });
      await prisma.payment.update({
        where: { id: payment.id },
        data: { invoice_id: invoice.id },
      });
    }

    // Reactivate if suspended
    if (subscriber.status === 'SUSPENDED') {
      await prisma.subscriber.update({
        where: { id: subscriber.id },
        data: { status: 'ACTIVE' },
      });
      // Re-enable on MikroTik
      const { mikrotikService } = await import('./mikrotik.service.js');
      await mikrotikService.enablePppoeSecret(subscriber, tenantId).catch(() => {});
    }

    // Send SMS confirmation
    await smsService.send({
      tenant: subscriber.tenant,
      to: subscriber.phone,
      type: 'PAYMENT_RECEIVED',
      data: { name: subscriber.full_name, amount, receipt: mpesaReceipt },
    });

    logger.info('M-Pesa payment processed', { subscriberId: subscriber.id, amount, mpesaReceipt });
  }

  // ── Format phone to 254XXXXXXXXX ─────────────────────────────────────
  formatPhone(phone) {
    const clean = phone.replace(/\D/g, '');
    if (clean.startsWith('0')) return `254${clean.slice(1)}`;
    if (clean.startsWith('254')) return clean;
    if (clean.startsWith('+254')) return clean.slice(1);
    return `254${clean}`;
  }
}

export const mpesaService = new MpesaService();
