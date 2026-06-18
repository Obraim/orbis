import RouterOSAPI from 'node-routeros';
import { decrypt } from '../utils/crypto.js';
import { prisma } from '../utils/prisma.js';
import { logger } from '../utils/logger.js';

class MikroTikService {
  // ── Create a RouterOS API connection ─────────────────────────────────
  async connect(device) {
    const password = decrypt(device.password);
    const conn = new RouterOSAPI({
      host: device.ip_address,
      user: device.username,
      password,
      port: device.port || 8728,
      timeout: 10,
    });
    await conn.connect();
    return conn;
  }

  // ── Test connection and update device status ──────────────────────────
  async testConnection(deviceId, tenantId) {
    const device = await prisma.mikrotikDevice.findFirst({
      where: { id: deviceId, tenant_id: tenantId },
    });
    if (!device) throw new Error('Device not found');

    let conn;
    try {
      conn = await this.connect(device);
      const identity = await conn.write('/system/identity/print');
      await prisma.mikrotikDevice.update({
        where: { id: deviceId },
        data: { status: 'ONLINE', last_seen: new Date() },
      });
      return { success: true, identity: identity[0]?.name };
    } catch (err) {
      await prisma.mikrotikDevice.update({
        where: { id: deviceId },
        data: { status: 'OFFLINE' },
      });
      throw new Error(`Connection failed: ${err.message}`);
    } finally {
      conn?.close();
    }
  }

  // ── Get active PPPoE sessions ─────────────────────────────────────────
  async getActivePppoeSessions(device) {
    let conn;
    try {
      conn = await this.connect(device);
      const sessions = await conn.write('/ppp/active/print');
      return sessions.map((s) => ({
        id: s['.id'],
        name: s.name,
        address: s.address,
        uptime: s.uptime,
        rx_bytes: parseInt(s['rx-bytes'] || 0),
        tx_bytes: parseInt(s['tx-bytes'] || 0),
        caller_id: s['caller-id'],
      }));
    } finally {
      conn?.close();
    }
  }

  // ── Add PPPoE secret (new subscriber) ────────────────────────────────
  async addPppoeSecret(subscriber, packageData, device) {
    let conn;
    try {
      conn = await this.connect(device);
      await conn.write('/ppp/secret/add', [
        `=name=${subscriber.pppoe_username}`,
        `=password=${subscriber.pppoe_password}`,
        `=service=pppoe`,
        `=profile=default`,
        `=comment=Orbis:${subscriber.id}`,
      ]);

      // Set speed limit via queue
      await this.setSpeedLimit(conn, subscriber, packageData);
      logger.info('PPPoE secret added', { username: subscriber.pppoe_username });
    } finally {
      conn?.close();
    }
  }

  // ── Disable PPPoE secret (suspend) ───────────────────────────────────
  async disablePppoeSecret(subscriber, tenantId) {
    const devices = await prisma.mikrotikDevice.findMany({
      where: { tenant_id: tenantId, status: 'ONLINE' },
    });

    for (const device of devices) {
      let conn;
      try {
        conn = await this.connect(device);
        const secrets = await conn.write('/ppp/secret/print', [`?name=${subscriber.pppoe_username}`]);
        if (secrets.length > 0) {
          await conn.write('/ppp/secret/set', [
            `=.id=${secrets[0]['.id']}`,
            `=disabled=yes`,
          ]);
          // Kick active session
          const active = await conn.write('/ppp/active/print', [`?name=${subscriber.pppoe_username}`]);
          if (active.length > 0) {
            await conn.write('/ppp/active/remove', [`=.id=${active[0]['.id']}`]);
          }
          logger.info('PPPoE secret disabled', { username: subscriber.pppoe_username });
        }
      } catch (err) {
        logger.error('Failed to disable PPPoE on device', { device: device.name, err: err.message });
      } finally {
        conn?.close();
      }
    }
  }

  // ── Enable PPPoE secret (reactivate) ─────────────────────────────────
  async enablePppoeSecret(subscriber, tenantId) {
    const devices = await prisma.mikrotikDevice.findMany({
      where: { tenant_id: tenantId, status: 'ONLINE' },
    });

    for (const device of devices) {
      let conn;
      try {
        conn = await this.connect(device);
        const secrets = await conn.write('/ppp/secret/print', [`?name=${subscriber.pppoe_username}`]);
        if (secrets.length > 0) {
          await conn.write('/ppp/secret/set', [
            `=.id=${secrets[0]['.id']}`,
            `=disabled=no`,
          ]);
          logger.info('PPPoE secret enabled', { username: subscriber.pppoe_username });
        }
      } catch (err) {
        logger.error('Failed to enable PPPoE on device', { device: device.name, err: err.message });
      } finally {
        conn?.close();
      }
    }
  }

  // ── Set speed limit via Simple Queue ─────────────────────────────────
  async setSpeedLimit(conn, subscriber, packageData) {
    const target = subscriber.static_ip || subscriber.pppoe_username;
    const maxLimit = `${packageData.speed_upload}M/${packageData.speed_download}M`;

    const queues = await conn.write('/queue/simple/print', [`?name=Orbis:${subscriber.id}`]);
    if (queues.length > 0) {
      await conn.write('/queue/simple/set', [
        `=.id=${queues[0]['.id']}`,
        `=max-limit=${maxLimit}`,
      ]);
    } else {
      await conn.write('/queue/simple/add', [
        `=name=Orbis:${subscriber.id}`,
        `=target=${target}`,
        `=max-limit=${maxLimit}`,
        `=comment=Orbis:${subscriber.id}`,
      ]);
    }
  }

  // ── Get active hotspot sessions ───────────────────────────────────────
  async getActiveHotspotSessions(device) {
    let conn;
    try {
      conn = await this.connect(device);
      const sessions = await conn.write('/ip/hotspot/active/print');
      return sessions.map((s) => ({
        id: s['.id'],
        user: s.user,
        address: s.address,
        uptime: s.uptime,
        rx_bytes: parseInt(s['bytes-in'] || 0),
        tx_bytes: parseInt(s['bytes-out'] || 0),
        mac: s['mac-address'],
      }));
    } finally {
      conn?.close();
    }
  }

  // ── Get interface traffic stats ───────────────────────────────────────
  async getInterfaceStats(device, interfaceName = 'ether1') {
    let conn;
    try {
      conn = await this.connect(device);
      const stats = await conn.write('/interface/monitor-traffic', [
        `=interface=${interfaceName}`,
        `=once=`,
      ]);
      return stats[0] || {};
    } finally {
      conn?.close();
    }
  }

  // ── Add hotspot user (voucher activation) ────────────────────────────
  async addHotspotUser(device, { username, password, profile, comment }) {
    let conn;
    try {
      conn = await this.connect(device);
      await conn.write('/ip/hotspot/user/add', [
        `=name=${username}`,
        `=password=${password}`,
        `=profile=${profile}`,
        `=comment=${comment || 'Orbis'}`,
      ]);
    } finally {
      conn?.close();
    }
  }

  // ── Remove hotspot user ───────────────────────────────────────────────
  async removeHotspotUser(device, username) {
    let conn;
    try {
      conn = await this.connect(device);
      const users = await conn.write('/ip/hotspot/user/print', [`?name=${username}`]);
      if (users.length > 0) {
        await conn.write('/ip/hotspot/user/remove', [`=.id=${users[0]['.id']}`]);
      }
    } finally {
      conn?.close();
    }
  }
}

export const mikrotikService = new MikroTikService();
