import { query, cors } from '../_db.js'

export default async function handler(req, res) {
  cors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()

  // GET /api/templates
  if (req.method === 'GET') {
    try {
      const rows = await query('SELECT * FROM templates ORDER BY created_at ASC')
      return res.status(200).json(rows.map(deserialize))
    } catch (err) {
      console.error(err)
      return res.status(500).json({ error: err.message })
    }
  }

  // POST /api/templates — create or update
  if (req.method === 'POST') {
    try {
      const t = req.body
      await query(`
        INSERT INTO templates (id, name, exercises)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE name=VALUES(name), exercises=VALUES(exercises)
      `, [t.id, t.name, JSON.stringify(t.exercises || [])])
      return res.status(200).json({ ok: true })
    } catch (err) {
      console.error(err)
      return res.status(500).json({ error: err.message })
    }
  }

  return res.status(405).json({ error: 'Method not allowed' })
}

function deserialize(row) {
  return {
    id:        row.id,
    name:      row.name,
    exercises: typeof row.exercises === 'string' ? JSON.parse(row.exercises) : (row.exercises || []),
  }
}
