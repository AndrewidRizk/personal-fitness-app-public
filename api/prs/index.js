import { query, cors } from '../_db.js'

export default async function handler(req, res) {
  cors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()

  // GET /api/prs — returns { exerciseName: { weight, reps, e1rm, date } }
  if (req.method === 'GET') {
    try {
      const rows = await query('SELECT * FROM prs')
      const prs = {}
      for (const row of rows) {
        prs[row.exercise_name] = {
          exerciseName: row.exercise_name,
          weight: row.weight,
          reps:   row.reps,
          e1rm:   row.e1rm,
          date:   row.date instanceof Date ? row.date.toISOString() : row.date,
        }
      }
      return res.status(200).json(prs)
    } catch (err) {
      console.error(err)
      return res.status(500).json({ error: err.message })
    }
  }

  // POST /api/prs — upsert one PR  { exerciseName, weight, reps, e1rm, date }
  if (req.method === 'POST') {
    try {
      const { exerciseName, weight, reps, e1rm, date } = req.body
      await query(`
        INSERT INTO prs (exercise_name, weight, reps, e1rm, date)
        VALUES (?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          weight=VALUES(weight), reps=VALUES(reps),
          e1rm=VALUES(e1rm),     date=VALUES(date)
      `, [exerciseName, weight, reps, e1rm, date])
      return res.status(200).json({ ok: true })
    } catch (err) {
      console.error(err)
      return res.status(500).json({ error: err.message })
    }
  }

  return res.status(405).json({ error: 'Method not allowed' })
}
