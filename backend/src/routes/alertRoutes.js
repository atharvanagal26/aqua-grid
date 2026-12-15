const express = require('express');
const nodemailer = require('nodemailer');
const db = require('../db');
const { requireAuth } = require('../middleware/authMiddleware');

const router = express.Router();

// Configure Gmail SMTP transporter using credentials from backend/.env
const mailTransporter =
  process.env.EMAIL_USER && process.env.EMAIL_PASS
    ? nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: process.env.EMAIL_USER,
          pass: process.env.EMAIL_PASS,
        },
      })
    : null;

async function sendIncidentEmail(device, reading, severity, message) {
  if (!mailTransporter) {
    console.warn('Email skipped: EMAIL_USER or EMAIL_PASS missing in backend/.env');
    return;
  }

  try {
    // Send to the latest registered operator, falling back to EMAIL_USER
    const userRes = await db.query('SELECT email FROM users ORDER BY id DESC LIMIT 1');
    const recipient = userRes.rows[0]?.email || process.env.EMAIL_USER;

    const info = await mailTransporter.sendMail({
      from: `"A.Q.U.A.-G.R.I.D. Alert System" <${process.env.EMAIL_USER}>`,
      to: recipient,
      subject: `[${severity} ALERT] Pipeline Anomaly on ${device.device_uid}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 560px; border: 1px solid #d6cfc2; border-radius: 6px; padding: 18px;">
          <h2 style="color: ${severity === 'BURST' ? '#b91c1c' : '#b45309'}; margin-top: 0;">
            A.Q.U.A.–G.R.I.D. ${severity} DETECTED
          </h2>
          <p><strong>Sensor Node:</strong> ${device.device_uid} (${device.location || 'Field Sector'})</p>
          <p><strong>Pressure:</strong> ${Number(reading.pressure_bar).toFixed(2)} BAR</p>
          <p><strong>Flow Rate:</strong> ${Number(reading.flow_rate_lpm).toFixed(1)} L/MIN</p>
          <p><strong>Action Required:</strong> ${message}</p>
          <hr style="border: none; border-top: 1px solid #e5e0d8; margin: 14px 0;" />
          <p style="font-size: 12px; color: #57534e;">
            Log in to the A.Q.U.A.–G.R.I.D. Operator Dashboard to inspect and mark this incident resolved.
          </p>
        </div>
      `,
    });

    console.log(`Alert email sent to ${recipient} (ID: ${info.messageId})`);
  } catch (err) {
    console.error('Alert email failed:', err.message);
  }
}

// Ensure persistent alerts table and all required columns exist in Neon PostgreSQL
async function ensureAlertsTable() {
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS alerts (
        id SERIAL PRIMARY KEY,
        device_id INTEGER REFERENCES devices(id) ON DELETE CASCADE,
        device_uid VARCHAR(64),
        severity VARCHAR(20) NOT NULL DEFAULT 'LEAK',
        pressure_bar NUMERIC(6, 2),
        flow_rate_lpm NUMERIC(8, 2),
        message TEXT NOT NULL DEFAULT 'Pipeline anomaly detected',
        status VARCHAR(20) DEFAULT 'OPEN',
        resolved_by VARCHAR(150),
        resolved_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await db.query(`
      ALTER TABLE alerts ADD COLUMN IF NOT EXISTS device_id INTEGER REFERENCES devices(id) ON DELETE CASCADE;
      ALTER TABLE alerts ADD COLUMN IF NOT EXISTS device_uid VARCHAR(64);
      ALTER TABLE alerts ADD COLUMN IF NOT EXISTS severity VARCHAR(20) DEFAULT 'LEAK';
      ALTER TABLE alerts ADD COLUMN IF NOT EXISTS pressure_bar NUMERIC(6, 2);
      ALTER TABLE alerts ADD COLUMN IF NOT EXISTS flow_rate_lpm NUMERIC(8, 2);
      ALTER TABLE alerts ADD COLUMN IF NOT EXISTS message TEXT DEFAULT 'Pipeline anomaly detected';
      ALTER TABLE alerts ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'OPEN';
      ALTER TABLE alerts ADD COLUMN IF NOT EXISTS resolved_by VARCHAR(150);
      ALTER TABLE alerts ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;
      ALTER TABLE alerts ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
    `);

    await db.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'alerts' AND column_name = 'alert_type') THEN
          ALTER TABLE alerts ALTER COLUMN alert_type DROP NOT NULL;
        END IF;
        IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'alerts' AND column_name = 'reading_id') THEN
          ALTER TABLE alerts ALTER COLUMN reading_id DROP NOT NULL;
        END IF;
      END $$;
    `);

    await db.query(`
      UPDATE alerts a
      SET device_uid = d.device_uid
      FROM devices d
      WHERE a.device_id = d.id AND a.device_uid IS NULL;
    `);
  } catch (err) {
    console.error('Failed to verify/migrate alerts table:', err.message);
  }
}

const alertsTableReady = ensureAlertsTable();

// Helper called from deviceRoutes.js whenever a LEAK or BURST reading arrives
async function recordIncidentIfNeeded(device, reading) {
  const severity = String(reading.status || '').toUpperCase();
  if (!['LEAK', 'BURST'].includes(severity)) return null;

  await alertsTableReady;

  const message =
    severity === 'BURST'
      ? 'Sudden pressure loss / surge discharge — inspect main valve immediately.'
      : 'Low line pressure or abnormal seepage flow detected.';

  // Send email alert immediately
  await sendIncidentEmail(device, reading, severity, message);

  const existingOpen = await db.query(
    `
    SELECT id FROM alerts
    WHERE device_uid = $1 AND status = 'OPEN' AND severity = $2
    ORDER BY created_at DESC
    LIMIT 1
    `,
    [device.device_uid, severity]
  );

  if (existingOpen.rows.length > 0) {
    const updated = await db.query(
      `
      UPDATE alerts
      SET pressure_bar = $1, flow_rate_lpm = $2, created_at = NOW()
      WHERE id = $3
      RETURNING *
      `,
      [reading.pressure_bar, reading.flow_rate_lpm, existingOpen.rows[0].id]
    );
    return updated.rows[0];
  }

  const inserted = await db.query(
    `
    INSERT INTO alerts (device_id, device_uid, severity, pressure_bar, flow_rate_lpm, message, status)
    VALUES ($1, $2, $3, $4, $5, $6, 'OPEN')
    RETURNING *
    `,
    [
      device.id,
      device.device_uid,
      severity,
      reading.pressure_bar,
      reading.flow_rate_lpm,
      message,
    ]
  );

  return inserted.rows[0];
}

// GET /api/alerts
router.get('/', requireAuth, async (req, res, next) => {
  try {
    await alertsTableReady;
    const deviceUid = String(req.query.device_uid || '').trim().toUpperCase();

    const query = deviceUid
      ? `
        SELECT * FROM alerts
        WHERE device_uid = $1
        ORDER BY CASE WHEN status = 'OPEN' THEN 0 ELSE 1 END, created_at DESC
        LIMIT 25
      `
      : `
        SELECT * FROM alerts
        ORDER BY CASE WHEN status = 'OPEN' THEN 0 ELSE 1 END, created_at DESC
        LIMIT 25
      `;

    const result = deviceUid ? await db.query(query, [deviceUid]) : await db.query(query);
    res.status(200).json({ alerts: result.rows });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/alerts/:id/resolve
router.patch('/:id/resolve', requireAuth, async (req, res, next) => {
  try {
    await alertsTableReady;
    const alertId = parseInt(req.params.id, 10);
    if (Number.isNaN(alertId)) {
      return res.status(400).json({ error: 'Invalid alert ID' });
    }

    const resolvedBy = req.user.full_name || req.user.email || 'Authenticated Operator';

    const updateRes = await db.query(
      `
      UPDATE alerts
      SET status = 'RESOLVED', resolved_by = $1, resolved_at = NOW()
      WHERE id = $2
      RETURNING *
      `,
      [resolvedBy, alertId]
    );

    if (updateRes.rows.length === 0) {
      return res.status(404).json({ error: 'Alert not found' });
    }

    res.status(200).json({
      message: 'Incident marked as resolved',
      alert: updateRes.rows[0],
    });
  } catch (error) {
    next(error);
  }
});

module.exports = { router, recordIncidentIfNeeded };