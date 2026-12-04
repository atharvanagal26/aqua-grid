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

module.exports = router;