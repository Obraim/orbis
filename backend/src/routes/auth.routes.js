import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../utils/prisma.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { auditLog } from '../utils/audit.js';

const router = Router();

// POST /api/auth/register — create ISP tenant + admin user
router.post('/register', async (req, res) => {
  try {
    const { companyName, subdomain, name, email, password, phone } = req.body;

    const exists = await prisma.tenant.findUnique({ where: { subdomain } });
    if (exists) return res.status(400).json({ success: false, message: 'Subdomain already taken' });

    const emailExists = await prisma.user.findFirst({ where: { email } });
    if (emailExists) return res.status(400).json({ success: false, message: 'Email already registered' });

    const password_hash = await bcrypt.hash(password, parseInt(process.env.BCRYPT_ROUNDS) || 12);

    const tenant = await prisma.tenant.create({
      data: {
        name: companyName,
        subdomain: subdomain.toLowerCase(),
        phone,
        email,
        plan: 'TRIAL',
        users: {
          create: { name, email, password_hash, role: 'ADMIN' },
        },
      },
      include: { users: true },
    });

    const user = tenant.users[0];
    const { accessToken, refreshToken } = generateTokens(user);

    res.status(201).json({
      success: true,
      message: 'Account created successfully',
      data: { user: sanitizeUser(user), tenant: sanitizeTenant(tenant), accessToken, refreshToken },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await prisma.user.findFirst({
      where: { email },
      include: { tenant: true },
    });

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }
    if (user.status === 'INACTIVE') {
      return res.status(403).json({ success: false, message: 'Account disabled' });
    }

    await prisma.user.update({ where: { id: user.id }, data: { last_login: new Date() } });
    const { accessToken, refreshToken } = generateTokens(user);

    res.json({
      success: true,
      data: { user: sanitizeUser(user), tenant: sanitizeTenant(user.tenant), accessToken, refreshToken },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/auth/refresh
router.post('/refresh', async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return res.status(401).json({ success: false, message: 'No refresh token' });

    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    const user = await prisma.user.findUnique({ where: { id: decoded.userId }, include: { tenant: true } });
    if (!user) return res.status(401).json({ success: false, message: 'Invalid token' });

    const tokens = generateTokens(user);
    res.json({ success: true, data: tokens });
  } catch {
    res.status(401).json({ success: false, message: 'Invalid refresh token' });
  }
});

// GET /api/auth/me
router.get('/me', authenticate, (req, res) => {
  res.json({ success: true, data: { user: sanitizeUser(req.user), tenant: sanitizeTenant(req.user.tenant) } });
});

// POST /api/auth/logout
router.post('/logout', authenticate, (req, res) => {
  res.json({ success: true, message: 'Logged out' });
});

function generateTokens(user) {
  const payload = { userId: user.id, tenantId: user.tenant_id, role: user.role };
  const accessToken = jwt.sign(payload, process.env.JWT_ACCESS_SECRET, { expiresIn: process.env.JWT_ACCESS_EXPIRES || '15m' });
  const refreshToken = jwt.sign(payload, process.env.JWT_REFRESH_SECRET, { expiresIn: process.env.JWT_REFRESH_EXPIRES || '7d' });
  return { accessToken, refreshToken };
}

function sanitizeUser(user) {
  const { password_hash, ...rest } = user;
  return rest;
}

function sanitizeTenant(tenant) {
  const { mpesa_consumer_key, mpesa_consumer_secret, mpesa_passkey, airtel_client_secret, at_api_key, smtp_pass, ...rest } = tenant;
  return rest;
}

export default router;
