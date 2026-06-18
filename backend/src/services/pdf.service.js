import puppeteer from 'puppeteer';
import { prisma } from '../utils/prisma.js';
import { uploadToR2 } from './storage.service.js';
import { logger } from '../utils/logger.js';

export async function generateInvoicePdf(invoiceId) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: { subscriber: true, tenant: true },
  });
  if (!invoice) throw new Error('Invoice not found');

  const html = buildInvoiceHtml(invoice);

  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox'] });
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'networkidle0' });
  const pdfBuffer = await page.pdf({ format: 'A4', printBackground: true, margin: { top: '20mm', bottom: '20mm', left: '15mm', right: '15mm' } });
  await browser.close();

  const filename = `invoices/${invoice.tenant_id}/${invoice.invoice_number}.pdf`;
  const url = await uploadToR2(filename, pdfBuffer, 'application/pdf');

  await prisma.invoice.update({ where: { id: invoiceId }, data: { pdf_url: url } });
  logger.info('Invoice PDF generated', { invoiceId, url });
  return url;
}

function buildInvoiceHtml(invoice) {
  const { tenant, subscriber } = invoice;
  const color = tenant.primary_color || '#534AB7';
  const dueDate = new Date(invoice.due_date).toLocaleDateString('en-KE', { day: '2-digit', month: 'long', year: 'numeric' });
  const createdAt = new Date(invoice.created_at).toLocaleDateString('en-KE', { day: '2-digit', month: 'long', year: 'numeric' });

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8"/>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Helvetica Neue', Arial, sans-serif; font-size: 14px; color: #1a1a2e; }
  .header { background: ${color}; color: white; padding: 32px 40px; display: flex; justify-content: space-between; align-items: center; }
  .logo-text { font-size: 24px; font-weight: 600; letter-spacing: 0.05em; }
  .logo-sub { font-size: 11px; opacity: 0.7; letter-spacing: 0.1em; margin-top: 2px; }
  .invoice-tag { text-align: right; }
  .invoice-tag .label { font-size: 11px; opacity: 0.7; letter-spacing: 0.1em; text-transform: uppercase; }
  .invoice-tag .number { font-size: 22px; font-weight: 600; margin-top: 4px; }
  .body { padding: 40px; }
  .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; margin-bottom: 40px; }
  .meta-label { font-size: 11px; color: #888; text-transform: uppercase; letter-spacing: 0.07em; margin-bottom: 6px; }
  .meta-value { font-size: 15px; font-weight: 500; color: #1a1a2e; }
  .meta-value.small { font-size: 13px; font-weight: 400; color: #444; line-height: 1.6; }
  .status-badge { display: inline-block; padding: 4px 14px; border-radius: 100px; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; }
  .status-PAID { background: #d1fae5; color: #065f46; }
  .status-PENDING { background: #fef3c7; color: #92400e; }
  .status-OVERDUE { background: #fee2e2; color: #991b1b; }
  table { width: 100%; border-collapse: collapse; margin: 24px 0; }
  thead tr { background: #f8f7fe; }
  th { padding: 12px 16px; text-align: left; font-size: 12px; color: #888; text-transform: uppercase; letter-spacing: 0.06em; border-bottom: 2px solid #e4e2f4; }
  td { padding: 14px 16px; border-bottom: 1px solid #f0eef8; font-size: 14px; }
  .total-row { background: ${color}15; }
  .total-row td { font-weight: 600; font-size: 16px; padding: 16px; }
  .total-label { color: ${color}; }
  .footer { margin-top: 48px; padding-top: 24px; border-top: 1px solid #e4e2f4; display: flex; justify-content: space-between; font-size: 12px; color: #888; }
  .due-box { background: ${color}10; border-left: 3px solid ${color}; padding: 16px 20px; border-radius: 0 8px 8px 0; margin: 24px 0; }
  .due-box .due-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.07em; color: ${color}; font-weight: 600; }
  .due-box .due-date { font-size: 18px; font-weight: 600; color: #1a1a2e; margin-top: 4px; }
</style>
</head>
<body>
<div class="header">
  <div>
    <div class="logo-text">${tenant.name.toUpperCase()}</div>
    <div class="logo-sub">ISP BILLING</div>
  </div>
  <div class="invoice-tag">
    <div class="label">Invoice</div>
    <div class="number">${invoice.invoice_number}</div>
  </div>
</div>

<div class="body">
  <div class="meta-grid">
    <div>
      <div class="meta-label">Billed To</div>
      <div class="meta-value">${subscriber.full_name}</div>
      <div class="meta-value small">${subscriber.phone}</div>
      ${subscriber.email ? `<div class="meta-value small">${subscriber.email}</div>` : ''}
      ${subscriber.pppoe_username ? `<div class="meta-value small">Account: ${subscriber.pppoe_username}</div>` : ''}
    </div>
    <div>
      <div class="meta-label">Invoice Details</div>
      <div class="meta-value small">Date: ${createdAt}</div>
      <div style="margin-top:8px">
        <span class="status-badge status-${invoice.status}">${invoice.status}</span>
      </div>
    </div>
  </div>

  <div class="due-box">
    <div class="due-label">Payment Due</div>
    <div class="due-date">${dueDate}</div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Description</th>
        <th>Period</th>
        <th style="text-align:right">Amount</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Internet Subscription</td>
        <td>${createdAt} – ${dueDate}</td>
        <td style="text-align:right">KSh ${invoice.amount.toLocaleString('en-KE', { minimumFractionDigits: 2 })}</td>
      </tr>
    </tbody>
    <tfoot>
      <tr class="total-row">
        <td colspan="2" class="total-label">Total Due</td>
        <td style="text-align:right">KSh ${invoice.amount.toLocaleString('en-KE', { minimumFractionDigits: 2 })}</td>
      </tr>
    </tfoot>
  </table>

  <div class="footer">
    <div>
      <div>${tenant.name}</div>
      ${tenant.phone ? `<div>${tenant.phone}</div>` : ''}
      ${tenant.email ? `<div>${tenant.email}</div>` : ''}
    </div>
    <div style="text-align:right">
      <div>Pay via M-Pesa Paybill</div>
      ${tenant.mpesa_shortcode ? `<div>Shortcode: ${tenant.mpesa_shortcode}</div>` : ''}
      <div>Account: ${subscriber.pppoe_username || subscriber.phone}</div>
    </div>
  </div>
</div>
</body>
</html>`;
}
