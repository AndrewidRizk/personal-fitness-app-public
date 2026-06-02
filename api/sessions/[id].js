import { query, cors } from '../_db.js'

export default async function handler(req, res) {
  cors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()

  const { id } = req.query

  // PUT /api/sessions/:id — update name or other fields
  if (req.method === 'PUT') {
    try {
      const s = req.body
      const fields = []
      const values = []

      if (s.name !== undefined)           { fields.push('name=?');           values.push(s.name) }
      if (s.notes !== undefined)          { fields.push('notes=?');          values.push(s.notes) }
      if (s.completed !== undefined)      { fields.push('completed=?');      values.push(s.completed ? 1 : 0) }
      if (s.duration !== undefined)       { fields.push('duration=?');       values.push(s.duration) }
      if (s.exercises !== undefined)      { fields.push('exercises=?');      values.push(JSON.stringify(s.exercises)) }
      if (s.caloriesBurned !== undefined) { fields.push('calories_burned=?'); values.push(s.caloriesBurned != null ? Math.round(s.caloriesBurned) : null) }
      if (s.date !== undefined)           { fields.push('date=?');           values.push(s.date) }

      if (fields.length === 0) return res.status(400).json({ error: 'Nothing to update' })

      values.push(id)
      await query(`UPDATE sessions SET ${fields.join(', ')} WHERE id=?`, values)
      return res.status(200).json({ ok: true })
    } catch (err) {
      console.error(err)
      return res.status(500).json({ error: err.message })
    }
  }

  // DELETE /api/sessions/:id
  if (req.method === 'DELETE') {
    try {
      await query('DELETE FROM sessions WHERE id=?', [id])
      return res.status(200).json({ ok: true })
    } catch (err) {
      console.error(err)
      return res.status(500).json({ error: err.message })
    }
  }

  return res.status(405).json({ error: 'Method not allowed' })
}
