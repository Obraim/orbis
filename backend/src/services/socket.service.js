import { redis } from '../utils/redis.js';
import jwt from 'jsonwebtoken';
import { logger } from '../utils/logger.js';

export function setupSocketHandlers(io) {
  // Auth middleware for socket connections
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('No token'));
    try {
      const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
      socket.userId = decoded.userId;
      socket.tenantId = decoded.tenantId;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    logger.info('Socket connected', { userId: socket.userId });

    // Join tenant room for scoped broadcasts
    socket.join(`tenant:${socket.tenantId}`);

    // Subscribe to bandwidth updates via Redis pub/sub
    const subscriber = redis.duplicate();
    subscriber.psubscribe(`bandwidth:${socket.tenantId}:*`);
    subscriber.on('pmessage', (pattern, channel, message) => {
      const deviceId = channel.split(':')[2];
      socket.emit('bandwidth:update', { deviceId, stats: JSON.parse(message) });
    });

    socket.on('subscribe:device', (deviceId) => {
      socket.join(`device:${deviceId}`);
    });

    socket.on('disconnect', () => {
      subscriber.quit();
      logger.info('Socket disconnected', { userId: socket.userId });
    });
  });

  // Helper: broadcast to all clients in a tenant
  io.broadcastToTenant = (tenantId, event, data) => {
    io.to(`tenant:${tenantId}`).emit(event, data);
  };
}
