const db = require('./db');

async function seed() {
  try {
    await db.query(`
      INSERT INTO users (full_name, phone, email, password_hash, language, village)
      VALUES ('Atharv Anagal', '+919876543210', 'atharv@aquagrid.local', 'demo_hash_placeholder', 'mr', 'Charholi Budruk')
      ON CONFLICT (phone) DO NOTHING;
    `);

    const userRes = await db.query(
      `SELECT id FROM users WHERE phone = '+919876543210'`
    );
    const userId = userRes.rows[0].id;

    await db.query(
      `
      INSERT INTO devices (device_uid, user_id, name, location, max_flow_lpm, min_flow_lpm, status)
      VALUES ('AQUA-NODE-01', $1, 'Main Valve Line 1', 'North Canal Junction', 30.00, 2.00, 'GREY')
      ON CONFLICT (device_uid) DO NOTHING;
      `,
      [userId]
    );

    const devicesRes = await db.query(
      `SELECT id, device_uid, name, location, status FROM devices`
    );
    console.log('Seed completed. Registered devices:', devicesRes.rows);
    process.exit(0);
  } catch (error) {
    console.error('Error seeding database:', error.message);
    process.exit(1);
  }
}

seed();