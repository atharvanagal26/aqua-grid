const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/authMiddleware');
const { recordIncidentIfNeeded } = require('./alertRoutes');
const router = express.Router();

// GET /api/devices - List all registered pipeline devices (Protected)
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const result = await db.query(`
      SELECT
        id,
        device_uid,
        name,
        location,
        max_flow_lpm,
        min_flow_lpm,
        status,
        last_seen_at,
        created_at
      FROM devices
      ORDER BY id ASC
    `);
    res.status(200).json({ devices: result.rows });
  } catch (error) {
    next(error);
  }
});

// POST /api/devices - Register a new field sensor node (Protected)
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const deviceUid = String(req.body.device_uid || '')
      .trim()
      .toUpperCase();
    const name = String(req.body.name || '').trim();
    const location = String(req.body.location || '').trim();
    const minFlow = Number(req.body.min_flow_lpm);
    const maxFlow = Number(req.body.max_flow_lpm);

    if (!deviceUid || !name || !location) {
      return res
        .status(400)
        .json({ error: 'Node UID, valve/node name, and field location are required.' });
    }

    if (Number.isNaN(minFlow) || Number.isNaN(maxFlow) || minFlow < 0 || maxFlow <= minFlow) {
      return res
        .status(400)
        .json({ error: 'Max flow limit must be greater than min flow limit (and >= 0).' });
    }

    const existing = await db.query('SELECT id FROM devices WHERE device_uid = $1', [deviceUid]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: `Device UID "${deviceUid}" is already registered.` });
    }

    const insertRes = await db.query(
      `
      INSERT INTO devices (device_uid, name, location, min_flow_lpm, max_flow_lpm, status)
      VALUES ($1, $2, $3, $4, $5, 'OFFLINE')
      RETURNING id, device_uid, name, location, max_flow_lpm, min_flow_lpm, status, last_seen_at, created_at
      `,
      [deviceUid, name, location, minFlow, maxFlow]
    );

    res.status(201).json({
      message: 'Field sensor node registered',
      device: insertRes.rows[0],
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/devices/:uid/readings - Get latest readings for a specific device (Protected)
router.get('/:uid/readings', requireAuth, async (req, res, next) => {
  try {
    const { uid } = req.params;
    const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);

    const deviceRes = await db.query(
      'SELECT id, device_uid, name, location, status FROM devices WHERE device_uid = $1',
      [uid]
    );

    if (deviceRes.rows.length === 0) {
      return res.status(404).json({ error: 'Device not found' });
    }

    const device = deviceRes.rows[0];
    const readingsRes = await db.query(
      `
      SELECT id, flow_rate_lpm, total_volume_liters, pressure_bar, status, recorded_at
      FROM sensor_readings
      WHERE device_id = $1
      ORDER BY recorded_at DESC
      LIMIT $2
      `,
      [device.id, limit]
    );

    res.status(200).json({
      device,
      readings: readingsRes.rows,
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/devices/:uid/readings - Ingest sensor reading & evaluate leak/burst thresholds
router.post('/:uid/readings', async (req, res, next) => {
  try {
    const { uid } = req.params;
    const flowRate = Number(req.body.flow_rate_lpm);
    const pressureBar = Number(req.body.pressure_bar);
    const totalVolume = Number(req.body.total_volume_liters) || 0;

    if (Number.isNaN(flowRate) || Number.isNaN(pressureBar)) {
      return res.status(400).json({ error: 'flow_rate_lpm and pressure_bar must be valid numbers' });
    }

    const deviceRes = await db.query(
      'SELECT id, device_uid, min_flow_lpm, max_flow_lpm FROM devices WHERE device_uid = $1',
      [uid]
    );

    if (deviceRes.rows.length === 0) {
      return res.status(404).json({ error: 'Device not found' });
    }

    const device = deviceRes.rows[0];
    const minFlow = Number(device.min_flow_lpm) || 5;
    const maxFlow = Number(device.max_flow_lpm) || 60;

    let computedStatus = 'NORMAL';
    if (flowRate > maxFlow || pressureBar < 1.0) {
      computedStatus = 'BURST';
    } else if (flowRate < minFlow || pressureBar < 1.5) {
      computedStatus = 'LEAK';
    }

    const insertRes = await db.query(
      `
      INSERT INTO sensor_readings (device_id, flow_rate_lpm, total_volume_liters, pressure_bar, status)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, flow_rate_lpm, total_volume_liters, pressure_bar, status, recorded_at
      `,
      [device.id, flowRate, totalVolume, pressureBar, computedStatus]
    );
    await recordIncidentIfNeeded(device, insertRes.rows[0]);
    await db.query('UPDATE devices SET status = $1, last_seen_at = NOW() WHERE id = $2', [
      computedStatus,
      device.id,
    ]);

    res.status(201).json({
      device_uid: device.device_uid,
      reading: insertRes.rows[0],
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;