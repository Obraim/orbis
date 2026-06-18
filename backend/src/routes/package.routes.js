// ── package.routes.js ──────────────────────────────────────────────────────
import { Router } from 'express';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { prisma } from '../utils/prisma.js';
const router = Router();
router.use(authenticate);

router.get('/', async (req, res) => {
  const packages = await prisma.package.findMany({
    where: { tenant_id: req.tenantId },
    orderBy: { created_at: 'desc' },
  });
  res.json({ success: true, data: packages });
});

router.post('/', requireRole('ADMIN'), async (req, res) => {
  const pkg = await prisma.package.create({ data: { ...req.body, tenant_id: req.tenantId } });
  res.status(201).json({ success: true, data: pkg });
});

router.patch('/:id', requireRole('ADMIN'), async (req, res) => {
  const pkg = await prisma.package.findFirst({ where: { id: req.params.id, tenant_id: req.tenantId } });
  if (!pkg) return res.status(404).json({ success: false, message: 'Not found' });
  const updated = await prisma.package.update({ where: { id: pkg.id }, data: req.body });
  res.json({ success: true, data: updated });
});

router.delete('/:id', requireRole('ADMIN'), async (req, res) => {
  const pkg = await prisma.package.findFirst({ where: { id: req.params.id, tenant_id: req.tenantId } });
  if (!pkg) return res.status(404).json({ success: false, message: 'Not found' });
  await prisma.package.update({ where: { id: pkg.id }, data: { is_active: false } });
  res.json({ success: true, message: 'Package deactivated' });
});

export default router;
