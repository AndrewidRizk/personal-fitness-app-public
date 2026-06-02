import { query, cors } from '../_db.js'

export default async function handler(req, res) {
  cors(res)
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })

  try {
    // ── Sessions aggregates ───────────────────────────────────────────────────
    const [agg] = await query(`
      SELECT
        ROUND(SUM(duration) / 3600, 2)          AS activeHours,
        COUNT(DISTINCT DATE(date))               AS activeDays,
        COUNT(*)                                 AS totalWorkouts
      FROM sessions
      WHERE completed = 1
    `)

    // ── Workouts per week (last 12 weeks) ─────────────────────────────────────
    const weekRows = await query(`
      SELECT
        YEARWEEK(date, 1)  AS yw,
        DATE_FORMAT(
          DATE_ADD(date, INTERVAL(1 - DAYOFWEEK(date)) DAY),
          '%Y-W%v'
        )                  AS week,
        COUNT(*)           AS count
      FROM sessions
      WHERE completed = 1
        AND date >= DATE_SUB(NOW(), INTERVAL 12 WEEK)
      GROUP BY yw, week
      ORDER BY yw ASC
    `)

    // ── Workouts per day of week (Sun=0 … Sat=6) ──────────────────────────────
    const dowRows = await query(`
      SELECT
        DAYOFWEEK(date) - 1   AS dow,
        COUNT(*)              AS count
      FROM sessions
      WHERE completed = 1
      GROUP BY dow
      ORDER BY dow ASC
    `)
    const DOW_LABELS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
    const workoutsPerDayOfWeek = DOW_LABELS.map((label, i) => {
      const row = dowRows.find(r => Number(r.dow) === i)
      return { day: label, count: row ? Number(row.count) : 0 }
    })

    // ── PRs ───────────────────────────────────────────────────────────────────
    const prRows = await query(`
      SELECT exercise_name AS exercise, weight, reps, e1rm, date
      FROM prs
      ORDER BY e1rm DESC
    `)

    // ── Sport breakdown ───────────────────────────────────────────────────────
    const sportRows = await query(`
      SELECT sport, COUNT(*) AS count
      FROM sessions
      WHERE completed = 1
      GROUP BY sport
      ORDER BY count DESC
    `)

    return res.status(200).json({
      activeHours:         Number(agg.activeHours) || 0,
      activeDays:          Number(agg.activeDays)  || 0,
      totalWorkouts:       Number(agg.totalWorkouts) || 0,
      avgWorkoutsPerDay:   agg.activeDays > 0
        ? Math.round((Number(agg.totalWorkouts) / Number(agg.activeDays)) * 100) / 100
        : 0,
      workoutsPerWeek:     weekRows.map(r => ({ week: r.week, count: Number(r.count) })),
      workoutsPerDayOfWeek,
      sportBreakdown:      sportRows.map(r => ({ sport: r.sport, count: Number(r.count) })),
      prs:                 prRows.map(r => ({
        exercise: r.exercise,
        weight:   r.weight,
        reps:     r.reps,
        e1rm:     r.e1rm,
        date:     r.date instanceof Date ? r.date.toISOString() : r.date,
      })),
    })
  } catch (err) {
    console.error(err)
    return res.status(500).json({ error: err.message })
  }
}
