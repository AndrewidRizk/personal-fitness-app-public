import { query, cors } from '../_db.js'

const DEFAULTS = {
  unit:        'lbs',
  barWeight:   45,
  restTimer:   90,
  weeklyGoal:  4,
  rapidApiKey: '',
  unsplashKey: '',
}

export default async function handler(req, res) {
  cors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()

  // GET /api/settings — returns full settings object
  if (req.method === 'GET') {
    try {
      const rows = await query('SELECT `key`, value FROM settings')
      const settings = { ...DEFAULTS }
      for (const row of rows) {
        try { settings[row.key] = JSON.parse(row.value) } catch { settings[row.key] = row.value }
      }
      return res.status(200).json(settings)
    } catch (err) {
      console.error(err)
      return res.status(500).json({ error: err.message })
    }
  }

  // POST /api/settings — save full settings object
  if (req.method === 'POST') {
    try {
      const settings = req.body
      for (const [key, value] of Object.entries(settings)) {
        await query(`
          INSERT INTO settings (\`key\`, value) VALUES (?, ?)
          ON DUPLICATE KEY UPDATE value=VALUES(value)
        `, [key, JSON.stringify(value)])
      }
      return res.status(200).json({ ok: true })
    } catch (err) {
      console.error(err)
      return res.status(500).json({ error: err.message })
    }
  }

  return res.status(405).json({ error: 'Method not allowed' })
}
