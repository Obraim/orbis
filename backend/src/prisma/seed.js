import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Orbis database...');

  const tenant = await prisma.tenant.upsert({
    where: { subdomain: 'demo' },
    update: {},
    create: {
      name: 'Demo ISP Kenya',
      subdomain: 'demo',
      email: 'admin@demoisp.co.ke',
      phone: '0712345678',
      plan: 'PPPOE',
      status: 'ACTIVE',
    },
  });

  const password_hash = await bcrypt.hash('password123', 12);

  await prisma.user.upsert({
    where: { tenant_id_email: { tenant_id: tenant.id, email: 'admin@demoisp.co.ke' } },
    update: {},
    create: { tenant_id: tenant.id, name: 'Demo Admin', email: 'admin@demoisp.co.ke', password_hash, role: 'ADMIN' },
  });

  const packages = await Promise.all([
    prisma.package.upsert({ where: { id: 'pkg-home-5' }, update: {}, create: { id: 'pkg-home-5', tenant_id: tenant.id, name: 'Home 5Mbps', speed_download: 5, speed_upload: 2, price: 1200, billing_cycle: 'MONTHLY', type: 'PPPOE' } }),
    prisma.package.upsert({ where: { id: 'pkg-home-10' }, update: {}, create: { id: 'pkg-home-10', tenant_id: tenant.id, name: 'Home 10Mbps', speed_download: 10, speed_upload: 5, price: 2000, billing_cycle: 'MONTHLY', type: 'PPPOE' } }),
    prisma.package.upsert({ where: { id: 'pkg-biz-20' }, update: {}, create: { id: 'pkg-biz-20', tenant_id: tenant.id, name: 'Business 20Mbps', speed_download: 20, speed_upload: 10, price: 3500, billing_cycle: 'MONTHLY', type: 'PPPOE' } }),
    prisma.package.upsert({ where: { id: 'pkg-hs-daily' }, update: {}, create: { id: 'pkg-hs-daily', tenant_id: tenant.id, name: 'Hotspot Daily', speed_download: 5, speed_upload: 2, price: 50, billing_cycle: 'DAILY', type: 'HOTSPOT' } }),
  ]);

  const subs = await Promise.all([
    { name: 'John Kamau', phone: '0712345001', user: 'john_kamau', pkg: packages[1] },
    { name: 'Mary Wanjiku', phone: '0712345002', user: 'mary_wanjiku', pkg: packages[0] },
    { name: 'Peter Otieno', phone: '0712345003', user: 'peter_otieno', pkg: packages[2] },
    { name: 'Grace Muthoni', phone: '0712345004', user: 'grace_muthoni', pkg: packages[1] },
    { name: 'James Kariuki', phone: '0712345005', user: 'james_kariuki', pkg: packages[0] },
  ].map(async (s) => {
    const sub = await prisma.subscriber.upsert({
      where: { tenant_id_pppoe_username: { tenant_id: tenant.id, pppoe_username: s.user } },
      update: {},
      create: { tenant_id: tenant.id, full_name: s.name, phone: s.phone, pppoe_username: s.user, pppoe_password: 'pass1234', status: 'ACTIVE', balance: 0 },
    });
    const end = new Date(); end.setDate(end.getDate() + 30);
    await prisma.subscriberPackage.upsert({
      where: { id: `sp-${s.user}` },
      update: {},
      create: { id: `sp-${s.user}`, subscriber_id: sub.id, package_id: s.pkg.id, start_date: new Date(), end_date: end, status: 'ACTIVE' },
    });
    return sub;
  }));

  // Seed some payments
  for (const sub of subs.slice(0, 3)) {
    await prisma.payment.create({
      data: { tenant_id: tenant.id, subscriber_id: sub.id, amount: 2000, method: 'MPESA', mpesa_receipt: `NRX${Math.random().toString(36).slice(2,9).toUpperCase()}`, status: 'COMPLETED', paid_at: new Date() },
    });
  }

  console.log('Seed complete!');
  console.log('Login: admin@demoisp.co.ke / password123');
}

main().catch(console.error).finally(() => prisma.$disconnect());
