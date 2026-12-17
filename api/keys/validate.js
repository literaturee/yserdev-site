import { createHmac } from 'node:crypto';
import { getPool } from '../../lib/db.js';

function digestKey(key) {
  return createHmac('sha256', process.env.KEY_HASH_SECRET).update(key).digest('hex');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  if (!process.env.KEY_HASH_SECRET) return res.status(500).json({ ok: false, error: 'server_not_configured' });

  const { key, deviceId } = req.body ?? {};
  if (typeof key !== 'string' || !/^NEXT-\d{5}-\d{5}-\d{5}$/.test(key)) {
    return res.status(400).json({ ok: false, error: 'invalid_key_format' });
  }
  if (typeof deviceId !== 'string' || deviceId.length < 8 || deviceId.length > 200) {
    return res.status(400).json({ ok: false, error: 'invalid_device_id' });
  }

  try {
    const pool = getPool();
    const hash = digestKey(key);
    // PostgreSQL rechecks the WHERE condition after waiting on a concurrent row update,
    // so only the first device can claim an unbound key.
    const claimed = await pool.query(
      `UPDATE license_keys
         SET device_id = COALESCE(device_id, $2), first_used_at = COALESCE(first_used_at, NOW())
       WHERE key_hash = $1 AND revoked_at IS NULL
         AND (expires_at IS NULL OR expires_at > NOW())
         AND (device_id IS NULL OR device_id = $2)
       RETURNING expires_at, first_used_at`,
      [hash, deviceId]
    );
    if (claimed.rowCount) {
      const row = claimed.rows[0];
      return res.status(200).json({ ok: true, valid: true, expiresAt: row.expires_at, activatedAt: row.first_used_at });
    }

    const found = await pool.query(
      'SELECT expires_at, device_id, revoked_at FROM license_keys WHERE key_hash = $1 LIMIT 1', [hash]
    );
    if (!found.rowCount) return res.status(200).json({ ok: true, valid: false, error: 'key_not_found' });
    const row = found.rows[0];
    if (row.revoked_at) return res.status(200).json({ ok: true, valid: false, error: 'key_revoked' });
    if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) {
      return res.status(200).json({ ok: true, valid: false, error: 'key_expired' });
    }
    return res.status(200).json({ ok: true, valid: false, error: 'key_bound_to_another_device' });
  } catch (error) {
    console.error('key validation failed:', error);
    return res.status(500).json({ ok: false, error: 'internal_error' });
  }
}
