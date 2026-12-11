const express = require('express');
const db = require('../db');

const router = express.Router();

// GET /api/devices - List all registered pipeline devices
router.get('/', async (req, res, next) => {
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

// GET /api/devices/:uid/readings - Get latest readings for a specific device
router.get('/:uid/readings', async (req, res, next) => {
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

    await db.query(
      'UPDATE devices SET status = $1, last_seen_at = NOW() WHERE id = $2',
      [computedStatus, device.id]
    );

    res.status(201).json({
      device_uid: device.device_uid,
      reading: insertRes.rows[0],
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;