import { prisma } from './prisma.js';
import { logger } from './logger.js';

export async function auditLog({ tenantId, userId, action, entity, entityId, oldValue, newValue, ip }) {
  try {
    await prisma.auditLog.create({
      data: {
        tenant_id: tenantId,
        user_id: userId || null,
        action,
        entity_type: entity,
        entity_id: entityId || null,
        old_value: oldValue ? JSON.parse(JSON.stringify(oldValue)) : null,
        new_value: newValue ? JSON.parse(JSON.stringify(newValue)) : null,
        ip_address: ip || null,
      },
    });
  } catch (err) {
    logger.error('Audit log failed', { err: err.message });
  }
}
