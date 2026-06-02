import { query, cors } from '../_db.js'

export default async function handler(req, res) {
  cors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()

  // GET /api/sessions — return all completed sessions newest first
  if (req.method === 'GET') {
    try {
      const rows = await query(
        'SELECT * FROM sessions ORDER BY date DESC'
      )
      const sessions = rows.map(deserialize)
      return res.status(200).json(sessions)
    } catch (err) {
      console.error(err)
      return res.status(500).json({ error: err.message })
    }
  }

  // POST /api/sessions — create or update (upsert)
  if (req.method === 'POST') {
    try {
      const s = req.body
      await query(`
        INSERT INTO sessions
          (id, sport, name, date, duration, completed, exercises, notes,
           distance, distance_unit, pace, treadmill, score, opponent, intensity,
           calories_burned)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE
          sport=VALUES(sport), name=VALUES(name), date=VALUES(date),
          duration=VALUES(duration), completed=VALUES(completed),
          exercises=VALUES(exercises), notes=VALUES(notes),
          distance=VALUES(distance), distance_unit=VALUES(distance_unit),
          pace=VALUES(pace), treadmill=VALUES(treadmill),
          score=VALUES(score), opponent=VALUES(opponent), intensity=VALUES(intensity),
          calories_burned=VALUES(calories_burned)
      `, [
        s.id, s.sport || 'gym', s.name || null,
        s.date, s.duration || 0, s.completed ? 1 : 0,
        s.exercises ? JSON.stringify(s.exercises) : null,
        s.notes || null, s.distance || null,
        s.distanceUnit || null, s.pace || null,
        s.treadmill ? 1 : 0, s.score || null,
        s.opponent || null, s.intensity || null,
        s.caloriesBurned != null ? Math.round(s.caloriesBurned) : null,
      ])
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
    id:             row.id,
    sport:          row.sport,
    name:           row.name || null,
    date:           row.date instanceof Date ? row.date.toISOString() : row.date,
    duration:       row.duration,
    completed:      Boolean(row.completed),
    exercises:      typeof row.exercises === 'string' ? JSON.parse(row.exercises) : (row.exercises || []),
    notes:          row.notes || null,
    distance:       row.distance,
    distanceUnit:   row.distance_unit,
    pace:           row.pace,
    treadmill:      Boolean(row.treadmill),
    score:          row.score,
    opponent:       row.opponent,
    intensity:      row.intensity,
    caloriesBurned: row.calories_burned != null ? Number(row.calories_burned) : null,
  }
}
