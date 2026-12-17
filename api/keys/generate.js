import { createHmac, randomInt } from 'node:crypto';
import { getPool } from '../../lib/db.js';

const durations = { '1d': 1, '3d': 3, '7d': 7, '15d': 15, '30d': 30, permanent: null };
const pad = (n) => String(n).padStart(5, '0');

function makeKey() {
  return `NEXT-${pad(randomInt(0, 100000))}-${pad(randomInt(0, 100000))}-${pad(randomInt(0, 100000))}`;
}
function digestKey(key) {
  return createHmac('sha256', process.env.KEY_HASH_SECRET).update(key).digest('hex');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  const adminSecret = process.env.ADMIN_API_SECRET;
  if (!adminSecret || req.headers.authorization !== `Bearer ${adminSecret}`) {
    return res.status(401).json({ ok: false, error: 'unauthorized' });
  }
  if (!process.env.KEY_HASH_SECRET) return res.status(500).json({ ok: false, error: 'server_not_configured' });

  const { duration, count = 1 } = req.body ?? {};
  if (!Object.hasOwn(durations, duration)) return res.status(400).json({ ok: false, error: 'duration_must_be_1d_3d_7d_15d_30d_or_permanent' });
  if (!Number.isInteger(count) || count < 1 || count > 100) return res.status(400).json({ ok: false, error: 'count_must_be_1_to_100' });

  try {
    const pool = getPool();
    const keys = [];
    for (let i = 0; i < count; i++) {
      let key, inserted;
      // Retry only in the extremely unlikely event of a random collision.
      for (let attempt = 0; attempt < 5; attempt++) {
        key = makeKey();
        const days = durations[duration];
        const result = await pool.query(
          `INSERT INTO license_keys (key_hash, expires_at)
           VALUES ($1, CASE WHEN $2::integer IS NULL THEN NULL ELSE NOW() + ($2::integer * INTERVAL '1 day') END)
           ON CONFLICT (key_hash) DO NOTHING
           RETURNING expires_at`,
          [digestKey(key), days]
        );
        if (result.rowCount) { inserted = result.rows[0]; break; }
      }
      if (!inserted) throw new Error('Could not allocate a unique key');
      keys.push({ key, expiresAt: inserted.expires_at });
    }
    return res.status(201).json({ ok: true, duration, keys });
  } catch (error) {
    console.error('key generation failed:', error);
    return res.status(500).json({ ok: false, error: 'internal_error' });
  }
}
