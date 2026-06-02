import { query, cors } from '../_db.js'

export default async function handler(req, res) {
  cors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()

  // GET /api/body-stats
  if (req.method === 'GET') {
    try {
      const rows = await query('SELECT * FROM body_stats ORDER BY date DESC')
      return res.status(200).json(rows.map(deserialize))
    } catch (err) {
      console.error(err)
      return res.status(500).json({ error: err.message })
    }
  }

  // POST /api/body-stats — add entry
  if (req.method === 'POST') {
    try {
      const e = req.body
      await query(`
        INSERT INTO body_stats (id, date, weight, bodyfat, notes)
        VALUES (?, ?, ?, ?, ?)
      `, [e.id, e.date, e.weight || null, e.bodyfat || null, e.notes || null])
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
    id:      row.id,
    date:    row.date instanceof Date ? row.date.toISOString() : row.date,
    weight:  row.weight,
    bodyfat: row.bodyfat,
    notes:   row.notes,
  }
}
