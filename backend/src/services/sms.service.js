import AfricasTalking from '@africastalking/africastalking';
import { prisma } from '../utils/prisma.js';
import { logger } from '../utils/logger.js';

const SMS_TEMPLATES = {
  PAYMENT_RECEIVED: ({ name, amount, receipt }) =>
    `Dear ${name}, we have received your payment of KSh ${amount.toLocaleString()}. Receipt: ${receipt}. Your account is now active. Thank you! - Orbis`,

  ACCOUNT_SUSPENDED: ({ name, amount }) =>
    `Dear ${name}, your internet account has been suspended due to an outstanding balance of KSh ${amount.toLocaleString()}. Pay via M-Pesa to restore access. - Orbis`,

  ACCOUNT_REACTIVATED: ({ name }) =>
    `Dear ${name}, your internet account has been reactivated. Welcome back! Enjoy your connection. - Orbis`,

  EXPIRY_REMINDER: ({ name, days, amount, dueDate }) =>
    `Dear ${name}, your subscription expires in ${days} day(s) on ${dueDate}. Please pay KSh ${amount.toLocaleString()} to avoid suspension. - Orbis`,

  INVOICE_GENERATED: ({ name, invoiceNo, amount, dueDate }) =>
    `Dear ${name}, Invoice #${invoiceNo} of KSh ${amount.toLocaleString()} has been generated. Due: ${dueDate}. Pay via M-Pesa to avoid suspension. - Orbis`,

  OTP: ({ code }) =>
    `Your Orbis verification code is: ${code}. Valid for 10 minutes. Do not share this code.`,

  GENERAL: ({ message }) => message,
};

class SmsService {
  getClient(tenant) {
    const apiKey = tenant.at_api_key || process.env.AT_API_KEY;
    const username = tenant.at_username || process.env.AT_USERNAME;
    const AT = AfricasTalking({ apiKey, username });
    return AT.SMS;
  }

  formatPhone(phone) {
    const clean = phone.replace(/\D/g, '');
    if (clean.startsWith('0')) return `+254${clean.slice(1)}`;
    if (clean.startsWith('254')) return `+${clean}`;
    if (clean.startsWith('+254')) return clean;
    return `+254${clean}`;
  }

  async send({ tenant, to, type, data, subscriberId }) {
    const template = SMS_TEMPLATES[type];
    if (!template) throw new Error(`Unknown SMS type: ${type}`);
    const message = template(data);
    const phone = this.formatPhone(to);
    const senderId = tenant.at_sender_id || process.env.AT_SENDER_ID || 'ORBIS';

    // Log notification
    const notification = await prisma.notification.create({
      data: {
        tenant_id: tenant.id,
        subscriber_id: subscriberId || null,
        type,
        channel: 'SMS',
        message,
        status: 'PENDING',
      },
    });

    try {
      const sms = this.getClient(tenant);
      await sms.send({ to: [phone], message, from: senderId });

      await prisma.notification.update({
        where: { id: notification.id },
        data: { status: 'SENT', sent_at: new Date() },
      });

      logger.info('SMS sent', { to: phone, type });
    } catch (err) {
      await prisma.notification.update({
        where: { id: notification.id },
        data: { status: 'FAILED', error: err.message },
      });
      logger.error('SMS failed', { to: phone, type, error: err.message });
    }
  }

  async sendBulk({ tenant, recipients, message }) {
    const phones = recipients.map((r) => this.formatPhone(r.phone));
    const sms = this.getClient(tenant);
    const senderId = tenant.at_sender_id || process.env.AT_SENDER_ID || 'ORBIS';
    return sms.send({ to: phones, message, from: senderId });
  }
}

export const smsService = new SmsService();
