import { useState, useMemo, useEffect, useRef } from 'react'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  BarChart,
  Bar,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import FitnessDB from '../db/FitnessDB'
import { DEFAULT_EXERCISES } from '../db/exercises'
import { useAuth } from '../auth/useAuth'

const ADMIN_EMAIL = import.meta.env.VITE_ADMIN_EMAIL

function fmtDate(str, opts = { month: 'short', day: 'numeric' }) {
  if (!str) return ''
  // Parse YYYY-MM-DD or ISO timestamp without timezone shift
  const clean = typeof str === 'string' ? str.slice(0, 10) : str
  const [y, m, d] = clean.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', opts)
}

const ANALYTICS_COLORS = ['#fbbf24', '#22d3ee', '#fb7185', '#4ade80', '#a78bfa', '#fb923c', '#2dd4bf']

function sportLabel(sport) {
  return (sport || 'gym').replace(/-/g, ' ').replace(/\b\w/g, char => char.toUpperCase())
}

function loadExerciseLookup() {
  const lookup = new Map(DEFAULT_EXERCISES.map(exercise => [exercise.name, exercise]))
  try {
    const customExercises = JSON.parse(localStorage.getItem('custom_exercises') || '[]')
    for (const exercise of customExercises) {
      if (exercise?.name) lookup.set(exercise.name, exercise)
    }
  } catch {}
  return lookup
}

function buildProgressAnalytics(sessions) {
  const lookup = loadExerciseLookup()
  const muscleTotals = new Map()
  const activityTotals = new Map()

  for (const session of sessions) {
    if (!session?.completed) continue

    const activityName = session.sport === 'other' && session.name
      ? session.name.trim()
      : sportLabel(session.sport)
    const currentActivity = activityTotals.get(activityName) || { activity: activityName, count: 0, hours: 0 }
    currentActivity.count += 1
    currentActivity.hours += (session.duration || 0) / 3600
    activityTotals.set(activityName, currentActivity)

    if ((session.sport || 'gym') !== 'gym') continue

    for (const exercise of session.exercises || []) {
      const resolved = lookup.get(exercise.name)
      const muscle = exercise.muscle || resolved?.muscle || ''
      if (!muscle) continue
      const setCount = (exercise.sets || []).length
      if (setCount <= 0) continue
      muscleTotals.set(muscle, (muscleTotals.get(muscle) || 0) + setCount)
    }
  }

  return {
    muscleData: [...muscleTotals.entries()]
      .map(([muscle, sets]) => ({ muscle, sets }))
      .sort((a, b) => b.sets - a.sets),
    activityData: [...activityTotals.values()]
      .sort((a, b) => b.count - a.count || b.hours - a.hours),
  }
}

function MuscleBalanceChart({ sessions }) {
  const { muscleData } = useMemo(() => buildProgressAnalytics(sessions), [sessions])

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 800, textTransform: 'uppercase', marginBottom: 6 }}>
        Muscle Balance
      </div>
      <div style={{ color: 'var(--text-muted)', fontSize: 12, marginBottom: 14 }}>
        Radar chart based on total logged sets across your gym workouts.
      </div>
      {muscleData.length === 0 ? (
        <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '20px 0' }}>
          Log a few gym workouts to see muscle balance.
        </div>
      ) : (
        <>
          <ResponsiveContainer width="100%" height={260}>
            <RadarChart data={muscleData}>
              <PolarGrid stroke="rgba(148,163,184,0.24)" />
              <PolarAngleAxis dataKey="muscle" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
              <PolarRadiusAxis tick={{ fill: 'var(--text-muted)', fontSize: 10 }} />
              <Radar dataKey="sets" stroke="#fbbf24" fill="#fbbf24" fillOpacity={0.3} />
              <Tooltip
                contentStyle={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8 }}
                formatter={(value) => [`${value} sets`, 'Volume']}
              />
            </RadarChart>
          </ResponsiveContainer>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
            {muscleData.slice(0, 6).map((entry, index) => (
              <span key={entry.muscle} style={{
                background: `${ANALYTICS_COLORS[index % ANALYTICS_COLORS.length]}22`,
                color: ANALYTICS_COLORS[index % ANALYTICS_COLORS.length],
                border: `1px solid ${ANALYTICS_COLORS[index % ANALYTICS_COLORS.length]}44`,
                borderRadius: 999,
                padding: '4px 10px',
                fontSize: 12,
              }}>
                {entry.muscle}: {entry.sets}
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function ActivityStatsChart({ sessions }) {
  const { activityData } = useMemo(() => buildProgressAnalytics(sessions), [sessions])
  const topActivities = activityData.slice(0, 6)

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 800, textTransform: 'uppercase', marginBottom: 6 }}>
        Activity Mix
      </div>
      <div style={{ color: 'var(--text-muted)', fontSize: 12, marginBottom: 14 }}>
        Counts every completed workout or sport session, including custom activity names.
      </div>
      {activityData.length === 0 ? (
        <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '20px 0' }}>
          Log activities to unlock sport and workout stats.
        </div>
      ) : (
        <>
          <ResponsiveContainer width="100%" height={Math.max(220, topActivities.length * 42)}>
            <BarChart data={topActivities} layout="vertical" margin={{ top: 0, right: 8, bottom: 0, left: 8 }}>
              <CartesianGrid stroke="rgba(148,163,184,0.12)" horizontal={false} />
              <XAxis type="number" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
              <YAxis type="category" dataKey="activity" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} width={90} />
              <Tooltip
                contentStyle={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8 }}
                formatter={(value, key, payload) => {
                  if (key === 'count') return [`${value} sessions`, payload.payload.activity]
                  return [`${payload.payload.hours.toFixed(1)} hours`, 'Time']
                }}
              />
              <Bar dataKey="count" radius={[0, 10, 10, 0]}>
                {topActivities.map((entry, index) => (
                  <Cell key={entry.activity} fill={ANALYTICS_COLORS[index % ANALYTICS_COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 12, alignItems: 'center', marginTop: 16 }}>
            <ResponsiveContainer width="100%" height={180}>
              <PieChart>
                <Pie data={topActivities} dataKey="count" nameKey="activity" innerRadius={42} outerRadius={68} paddingAngle={2}>
                  {topActivities.map((entry, index) => (
                    <Cell key={entry.activity} fill={ANALYTICS_COLORS[index % ANALYTICS_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8 }}
                  formatter={(value, _, payload) => [`${value} sessions`, payload.payload.activity]}
                />
              </PieChart>
            </ResponsiveContainer>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {topActivities.map((entry, index) => (
                <div key={entry.activity} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: ANALYTICS_COLORS[index % ANALYTICS_COLORS.length], flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: 13, fontWeight: 700, color: 'var(--text)', textTransform: 'uppercase' }}>
                      {entry.activity}
                    </div>
                    <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>
                      {entry.count} sessions · {entry.hours.toFixed(1)}h
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function ChartsDashboard() {
  const [sessions, setSessions] = useState([])

  useEffect(() => {
    FitnessDB.getSessions().then(all => setSessions(all.filter(session => session.completed))).catch(() => setSessions([]))
  }, [])

  return (
    <>
      <ExerciseChart />
      <MuscleBalanceChart sessions={sessions} />
      <ActivityStatsChart sessions={sessions} />
    </>
  )
}

// ── Exercise Chart ────────────────────────────────────────────────────────────
function ExerciseChart() {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState('')
  const [metric, setMetric] = useState('maxWeight')
  const [exerciseOptions, setExerciseOptions] = useState([])
  const [history, setHistory] = useState([])

  useEffect(() => {
    FitnessDB.getTrackedExercises().then(setExerciseOptions).catch(() => setExerciseOptions([]))
  }, [])

  useEffect(() => {
    if (selected || exerciseOptions.length === 0) return
    const firstHistoryExercise = exerciseOptions.find(exercise => exercise.source === 'history') || exerciseOptions[0]
    if (!firstHistoryExercise) return
    setSelected(firstHistoryExercise.key)
    setQuery(firstHistoryExercise.displayName)
  }, [exerciseOptions, selected])

  useEffect(() => {
    if (!selected) return
    FitnessDB.getExerciseHistory(selected).then(setHistory)
  }, [selected])

  const filtered = exerciseOptions.filter(exercise => {
    const q = query.toLowerCase()
    return (
      exercise.displayName.toLowerCase().includes(q) ||
      exercise.name.toLowerCase().includes(q) ||
      exercise.label.toLowerCase().includes(q) ||
      exercise.muscle.toLowerCase().includes(q)
    )
  })

  const selectedExercise = exerciseOptions.find(exercise => exercise.key === selected) || null

  const metricKeys = { maxWeight: 'Max Weight', totalVol: 'Total Volume', maxE1RM: 'Est. 1RM' }

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 800, textTransform: 'uppercase', marginBottom: 12 }}>
        Exercise Progress
      </div>
      <input type="search" placeholder="Search exercise…" value={query} onChange={e => { setQuery(e.target.value); setSelected(null); setHistory([]) }} style={{ marginBottom: 8 }} />
      {query && !selected && (
        <div style={{ background: 'var(--surface-2)', borderRadius: 10, overflow: 'hidden', marginBottom: 12 }}>
          {filtered.slice(0, 8).map(exercise => (
            <button key={exercise.key} onClick={() => { setSelected(exercise.key); setQuery(exercise.displayName) }}
              style={{ display: 'block', width: '100%', background: 'none', border: 'none', color: 'var(--text)', padding: '10px 14px', cursor: 'pointer', textAlign: 'left', borderBottom: '1px solid var(--border)', fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 700 }}>
              <div>{exercise.displayName}</div>
              {exercise.muscle && (
                <div style={{ color: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-body)' }}>
                  {exercise.muscle}
                </div>
              )}
            </button>
          ))}
        </div>
      )}
      {!query && exerciseOptions.length > 0 && (
        <div style={{ color: 'var(--text-muted)', fontSize: 12, marginBottom: 12 }}>
          Search across all logged, built-in, and custom exercises.
        </div>
      )}

      {selected && (
        <>
          {selectedExercise && (
            <div style={{ color: 'var(--text-muted)', fontSize: 12, marginBottom: 10 }}>
              Tracking {selectedExercise.displayName}
              {selectedExercise.muscle ? ` · ${selectedExercise.muscle}` : ''}
            </div>
          )}
          <div className="toggle-pill" style={{ marginBottom: 16 }}>
            {Object.entries(metricKeys).map(([k, label]) => (
              <button key={k} className={`toggle-pill-btn${metric === k ? ' active' : ''}`} onClick={() => setMetric(k)}>
                {label}
              </button>
            ))}
          </div>
          {history.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '24px 0' }}>No data yet</div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={history}>
                <XAxis dataKey="date" tickFormatter={fmtDate} tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 10 }} axisLine={false} tickLine={false} width={45} />
                <Tooltip
                  contentStyle={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8 }}
                  labelStyle={{ color: 'rgba(255,255,255,0.5)', fontSize: 12 }}
                  labelFormatter={fmtDate}
                  itemStyle={{ color: '#22d3ee' }}
                />
                <Line type="monotone" dataKey={metric} stroke="#22d3ee" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </>
      )}
    </div>
  )
}

// ── PR List ───────────────────────────────────────────────────────────────────
function PRList() {
  const [prs, setPrs] = useState([])
  useEffect(() => {
    FitnessDB.getPRs().then(all => setPrs(Object.values(all).sort((a,b) => new Date(b.date)-new Date(a.date))))
  }, [])
  return (
    <div style={{ marginBottom: 16 }}>
      <div className="section-header">
        <span className="section-title">PERSONAL RECORDS</span>
      </div>
      {prs.length === 0 && <div className="empty-state"><p>Log workouts to set PRs</p></div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {prs.map((pr, i) => (
          <div key={i} className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 22 }}>🏆</span>
              <div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 800, textTransform: 'uppercase' }}>{pr.exerciseName}</div>
                <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>{new Date(pr.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</div>
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <span className="badge-amber">{pr.weight} × {pr.reps}</span>
              <div style={{ color: 'var(--text-muted)', fontSize: 11, marginTop: 4 }}>e1RM {pr.e1rm.toFixed(0)}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Bookmark API weight sync ──────────────────────────────────────────────────
const BOOKMARK_API = 'https://personal-bookmark.vercel.app'

async function fetchBookmarkWeights() {
  // Fetch last 90 days of daily entries
  const end = new Date().toISOString().slice(0, 10)
  const start = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const url = `${BOOKMARK_API}/api/daily-entries/range?start_date=${start}&end_date=${end}`
  console.log('[BodyStats] fetching:', url)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const data = await res.json()
  console.log('[BodyStats] raw response:', JSON.stringify(data).slice(0, 300))

  // API returns { entries: { "YYYY-MM-DD": { weight, calorie_exact, ... }, ... } }
  const entriesObj = data.entries || data
  const entries = Array.isArray(entriesObj)
    ? entriesObj
    : Object.entries(entriesObj).map(([dateKey, val]) => ({ ...val, _dateKey: dateKey }))

  return entries
    .filter(e => {
      const w = parseFloat(e.weight)
      return !isNaN(w) && w > 0
    })
    .map(e => {
      // date key is the YYYY-MM-DD string from the object key, or entry_date field
      const dateStr = e._dateKey || e.date || (e.entry_date ? e.entry_date.slice(0, 10) : null)
      return {
        id: `bm_${dateStr}`,
        date: dateStr,
        weight: parseFloat(e.weight),
        calories: e.calorie_exact || null,
        calorieStatus: e.calorie_status || null,
        source: 'bookmark',
        unit: 'kg',   // bookmark app stores weight in kg
      }
    })
    .filter(e => e.date)
    .sort((a, b) => b.date.localeCompare(a.date))
}

// ── Body Stats ────────────────────────────────────────────────────────────────
function BodyStats({ settings, onWeightAdded }) {
  const { user } = useAuth()
  const isAdmin = user?.email === ADMIN_EMAIL
  const [localStats, setLocalStats] = useState([])
  const [bmStats, setBmStats] = useState([])
  const [bmLoading, setBmLoading] = useState(false)
  const [bmError, setBmError] = useState(null)
  const [showAdd, setShowAdd] = useState(false)
  const [weight, setWeight] = useState('')
  const [date, setDate] = useState(new Date().toISOString().slice(0,10))
  const [notes, setNotes] = useState('')

  useEffect(() => {
    FitnessDB.getBodyStats().then(setLocalStats)
    if (!isAdmin) return
    setBmLoading(true)
    fetchBookmarkWeights()
      .then(data => { setBmStats(data); setBmLoading(false) })
      .catch(err => { setBmError(err.message); setBmLoading(false) })
  }, [isAdmin])

  async function handleAdd() {
    const w = parseFloat(weight) || 0
    await FitnessDB.addBodyStat({ weight: w, date, notes, unit: settings.unit })
    const updated = await FitnessDB.getBodyStats()
    setLocalStats(updated)
    setShowAdd(false); setWeight(''); setNotes('')
    // Sync latest weight back to profile settings
    if (w > 0 && onWeightAdded) onWeightAdded(w, settings.unit)
  }

  // Merge local + bookmark stats for chart (deduplicate by date, local takes priority)
  const allStats = useMemo(() => {
    const localDates = new Set(localStats.map(s => s.date))
    const merged = [
      ...localStats.map(s => ({ ...s, source: 'local' })),
      ...bmStats.filter(s => !localDates.has(s.date)),
    ]
    return merged.sort((a, b) => a.date.localeCompare(b.date))
  }, [localStats, bmStats])

  // Latest weight from any source
  const latestEntry = allStats.length > 0 ? allStats[allStats.length - 1] : null

  return (
    <div style={{ marginBottom: 16 }}>
      <div className="section-header">
        <span className="section-title">BODY STATS</span>
        <button className="btn-icon" style={{ width: 36, height: 36, fontSize: 20, color: 'var(--accent)' }} onClick={() => setShowAdd(s => !s)}>+</button>
      </div>

      {/* Bookmark sync status — admin only */}
      {isAdmin && <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 6,
          background: 'var(--surface)', borderRadius: 10, padding: '6px 12px',
          border: '1px solid var(--border)', fontSize: 12,
        }}>
          <span style={{ fontSize: 14 }}>🔗</span>
          <span style={{ color: 'var(--text-secondary)' }}>Personal Journal</span>
          {bmLoading && <span style={{ color: 'var(--text-muted)' }}>syncing…</span>}
          {!bmLoading && !bmError && bmStats.length > 0 && (
            <span style={{ color: '#22c55e' }}>{bmStats.length} entries synced</span>
          )}
          {!bmLoading && bmError && (
            <span style={{ color: 'var(--danger)' }}>error: {bmError}</span>
          )}
          {!bmLoading && !bmError && bmStats.length === 0 && (
            <span style={{ color: 'var(--text-muted)' }}>no weight logged yet</span>
          )}
        </div>
        {latestEntry && (
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: 'var(--accent)' }}>
            {latestEntry.weight} <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{latestEntry.unit || settings.unit}</span>
          </div>
        )}
      </div>}

      {showAdd && (
        <div className="card-2" style={{ marginBottom: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <input type="date" value={date} onChange={e => setDate(e.target.value)} />
          <input type="number" placeholder={`Weight (${settings.unit})`} value={weight} onChange={e => setWeight(e.target.value)} />
          <input type="text" placeholder="Notes (optional)" value={notes} onChange={e => setNotes(e.target.value)} />
          <button className="btn-primary" onClick={handleAdd}>SAVE</button>
        </div>
      )}

      {allStats.length > 1 && (
        <div className="card" style={{ marginBottom: 12 }}>
          <ResponsiveContainer width="100%" height={160}>
            <LineChart data={allStats}>
              <XAxis dataKey="date" tickFormatter={fmtDate} tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 10 }} axisLine={false} tickLine={false} width={40} domain={['auto', 'auto']} />
              <Tooltip
                contentStyle={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8 }}
                itemStyle={{ color: '#22d3ee' }}
                labelStyle={{ color: 'rgba(255,255,255,0.5)', fontSize: 12 }}
                labelFormatter={fmtDate}
                formatter={(v, n, p) => [`${v} ${p.payload.unit || settings.unit}`, 'Weight']}
              />
              <Line type="monotone" dataKey="weight" stroke="#22d3ee" strokeWidth={2} dot={false} name="Weight" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {/* Bookmark entries */}
        {bmStats.map(s => (
          <div key={s.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderLeft: '3px solid rgba(34,211,238,0.4)' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800 }}>
                  {s.weight} <span style={{ fontSize: 14, color: 'var(--text-secondary)' }}>{s.unit}</span>
                </div>
                {s.calories && (
                  <span style={{ fontSize: 11, color: 'var(--text-muted)', background: 'var(--surface-2)', borderRadius: 6, padding: '2px 6px' }}>
                    {s.calories} kcal
                  </span>
                )}
              </div>
              <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                {fmtDate(s.date, { month: 'short', day: 'numeric', year: 'numeric' })} · <span style={{ color: 'rgba(34,211,238,0.7)' }}>📓 journal</span>
              </div>
            </div>
          </div>
        ))}

        {/* Local entries */}
        {localStats.map(s => (
          <div key={s.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800 }}>
                {s.weight} <span style={{ fontSize: 14, color: 'var(--text-secondary)' }}>{s.unit || settings.unit}</span>
              </div>
              <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                {fmtDate(s.date, { month: 'short', day: 'numeric', year: 'numeric' })}
              </div>
              {s.notes && <div style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 2 }}>{s.notes}</div>}
            </div>
            <button style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: '8px', fontSize: 16 }}
              onClick={async () => { await FitnessDB.deleteBodyStat(s.id); setLocalStats(await FitnessDB.getBodyStats()) }}>✕</button>
          </div>
        ))}

        {allStats.length === 0 && !bmLoading && (
          <div className="empty-state"><p>Track your body weight over time</p></div>
        )}
      </div>
    </div>
  )
}

// ── Progress Photos ───────────────────────────────────────────────────────────
function ProgressPhotos({ settings }) {
  const [photos, setPhotos] = useState([])
  const [loading, setLoading] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [preview, setPreview] = useState(null)
  const [photoDate, setPhotoDate] = useState(new Date().toISOString().slice(0,10))
  const [photoWeight, setPhotoWeight] = useState('')
  const [photoNotes, setPhotoNotes] = useState('')
  const [compareMode, setCompareMode] = useState(false)
  const [compareA, setCompareA] = useState(null)
  const [compareB, setCompareB] = useState(null)
  const [storageInfo, setStorageInfo] = useState(null)
  const fileRef = useRef()

  useMemo(() => {
    FitnessDB.getProgressPhotos().then(p => setPhotos(p))
    if (navigator.storage?.estimate) {
      navigator.storage.estimate().then(est => {
        setStorageInfo({ used: (est.usage / 1024 / 1024).toFixed(1), quota: (est.quota / 1024 / 1024).toFixed(0) })
      })
    }
  }, [])

  function handleFile(e) {
    const file = e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = ev => {
      // Compress to max 800px
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const scale = Math.min(1, 800 / img.width)
        canvas.width = img.width * scale
        canvas.height = img.height * scale
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
        setPreview(canvas.toDataURL('image/jpeg', 0.8))
      }
      img.src = ev.target.result
    }
    reader.readAsDataURL(file)
  }

  async function handleSave() {
    if (!preview) return
    setLoading(true)
    const entry = { id: Date.now().toString(), dataUrl: preview, date: photoDate, weight: parseFloat(photoWeight)||0, notes: photoNotes, unit: settings.unit }
    await FitnessDB.addProgressPhoto(entry)
    // Record that a progress photo was added today for weekly reminder tracking
    FitnessDB.setLastProgressPhotoDate(new Date().toISOString())
    const p = await FitnessDB.getProgressPhotos()
    setPhotos(p)
    setShowAdd(false); setPreview(null); setPhotoWeight(''); setPhotoNotes('')
    setLoading(false)
  }

  async function handleDelete(id) {
    await FitnessDB.deleteProgressPhoto(id)
    const p = await FitnessDB.getProgressPhotos()
    setPhotos(p)
  }

  function handleCompareSelect(photo) {
    if (!compareA) setCompareA(photo)
    else if (!compareB && photo.id !== compareA.id) setCompareB(photo)
    else { setCompareA(photo); setCompareB(null) }
  }

  return (
    <div style={{ marginBottom: 16 }}>
      <div className="section-header">
        <span className="section-title">PROGRESS PICS</span>
        <div style={{ display: 'flex', gap: 8 }}>
          {photos.length >= 2 && (
            <button className="btn-icon" style={{ fontSize: 12, padding: '0 12px', height: 36 }}
              onClick={() => { setCompareMode(m => !m); setCompareA(null); setCompareB(null) }}>
              {compareMode ? 'DONE' : 'COMPARE'}
            </button>
          )}
          <button className="btn-icon" style={{ width: 36, height: 36, fontSize: 20, color: 'var(--accent)' }}
            onClick={() => setShowAdd(s => !s)}>+</button>
        </div>
      </div>

      {storageInfo && (
        <div style={{ color: 'var(--text-muted)', fontSize: 11, marginBottom: 8 }}>
          Photos using ~{storageInfo.used} MB of local storage
          {parseFloat(storageInfo.used) > 50 && <span style={{ color: 'var(--danger)' }}> — nearing limit</span>}
        </div>
      )}

      {/* Compare mode */}
      {compareMode && compareA && compareB && (
        <div style={{ display: 'flex', gap: 4, marginBottom: 16 }}>
          <div style={{ flex: 1, textAlign: 'center' }}>
            <img src={compareA.dataUrl} alt="" style={{ width: '100%', borderRadius: 10, objectFit: 'cover' }} />
            <div style={{ color: 'var(--text-secondary)', fontSize: 12, marginTop: 4 }}>{fmtDate(compareA.date, { month: 'short', day: 'numeric', year: 'numeric' })}</div>
          </div>
          <div style={{ flex: 1, textAlign: 'center' }}>
            <img src={compareB.dataUrl} alt="" style={{ width: '100%', borderRadius: 10, objectFit: 'cover' }} />
            <div style={{ color: 'var(--text-secondary)', fontSize: 12, marginTop: 4 }}>{fmtDate(compareB.date, { month: 'short', day: 'numeric', year: 'numeric' })}</div>
          </div>
        </div>
      )}
      {compareMode && !(compareA && compareB) && (
        <div style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 12 }}>Tap two photos to compare them</div>
      )}

      {/* Add photo form */}
      {showAdd && (
        <div className="card-2" style={{ marginBottom: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" onChange={handleFile} style={{ display: 'none' }} />
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn-secondary" style={{ flex: 1 }} onClick={() => { fileRef.current.removeAttribute('capture'); fileRef.current.click() }}>
              📁 Library
            </button>
            <button className="btn-secondary" style={{ flex: 1 }} onClick={() => { fileRef.current.setAttribute('capture','environment'); fileRef.current.click() }}>
              📷 Camera
            </button>
          </div>
          {preview && <img src={preview} alt="preview" style={{ width: '100%', borderRadius: 10, objectFit: 'cover', maxHeight: 240 }} />}
          <input type="date" value={photoDate} onChange={e => setPhotoDate(e.target.value)} />
          <input type="number" placeholder={`Bodyweight (${settings.unit})`} value={photoWeight} onChange={e => setPhotoWeight(e.target.value)} />
          <textarea rows={2} placeholder="Notes (optional)" value={photoNotes} onChange={e => setPhotoNotes(e.target.value)} />
          {preview && <button className="btn-primary" onClick={handleSave} disabled={loading}>{loading ? 'SAVING…' : 'SAVE PHOTO'}</button>}
        </div>
      )}

      {/* Photo timeline */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {photos.map(p => (
          <div key={p.id} onClick={compareMode ? () => handleCompareSelect(p) : undefined}
            style={{
              border: compareMode && (compareA?.id === p.id || compareB?.id === p.id) ? '2px solid var(--accent)' : '1px solid var(--border)',
              borderRadius: 16, overflow: 'hidden', cursor: compareMode ? 'pointer' : 'default',
              transition: 'border-color 0.2s ease',
            }}>
            <img src={p.dataUrl} alt="" style={{ width: '100%', objectFit: 'cover', maxHeight: 400, display: 'block' }} />
            <div style={{ padding: '12px 14px', background: 'var(--surface)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span className="badge-amber">{fmtDate(p.date, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                  {p.weight > 0 && <span style={{ color: 'var(--text-secondary)', fontSize: 13, marginLeft: 8 }}>{p.weight} {p.unit}</span>}
                </div>
                <button style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', fontSize: 16, padding: '4px 8px' }}
                  onClick={() => handleDelete(p.id)}>✕</button>
              </div>
              {p.notes && <div style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 6 }}>{p.notes}</div>}
            </div>
          </div>
        ))}
        {photos.length === 0 && (
          <div className="empty-state"><p>Track your transformation</p></div>
        )}
      </div>
    </div>
  )
}

// ── Daily Calories Target ─────────────────────────────────────────────────────
const MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Other']

function todayDateKey() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}


function CaloriesTarget({ settings, onGoToBodyInfo }) {
  const [activityLevel, setActivityLevel] = useState(null)
  const [todayBurn, setTodayBurn] = useState(0)
  const [loading, setLoading] = useState(true)
  const [latestBodyStatWeight, setLatestBodyStatWeight] = useState(null)

  // ── Intake state ──
  const [intakeDate, setIntakeDate] = useState(todayDateKey())
  const [intakeEntries, setIntakeEntries] = useState([])
  const [intakeLoading, setIntakeLoading] = useState(false)
  const [showAddForm, setShowAddForm] = useState(false)
  const [formMealType, setFormMealType] = useState('Other')
  const [formCalories, setFormCalories] = useState('')
  const [formNotes, setFormNotes] = useState('')
  const [formError, setFormError] = useState('')
  const [formSaving, setFormSaving] = useState(false)
  const [editingId, setEditingId] = useState(null)

  // Resolve weight from all available sources (priority: journal > body_stats > settings.bodyWeight)
  const weightKg = useMemo(() => {
    if (settings.latestWeightKg) return settings.latestWeightKg
    if (latestBodyStatWeight) {
      const stat = latestBodyStatWeight
      if (!stat.unit || stat.unit === 'kg') return stat.weight
      return +(stat.weight / 2.205).toFixed(1)
    }
    if (!settings.bodyWeight) return null
    return settings.unit === 'kg'
      ? settings.bodyWeight
      : +(settings.bodyWeight / 2.205).toFixed(1)
  }, [settings.latestWeightKg, settings.bodyWeight, settings.unit, latestBodyStatWeight])

  useEffect(() => {
    async function load() {
      const [level, sessions, bodyStats] = await Promise.all([
        FitnessDB.getInferredActivityLevel(),
        FitnessDB.getSessions(),
        FitnessDB.getBodyStats(),
      ])
      setActivityLevel(level)
      if (bodyStats && bodyStats.length > 0) setLatestBodyStatWeight(bodyStats[0])

      // Today's burn from stored caloriesBurned in DB
      const todayKey = new Date().toISOString().slice(0, 10)
      const todaySessions = sessions.filter(s => {
        if (!s.completed) return false
        const d = new Date(s.date)
        const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
        return key === todayKey
      })
      const burned = todaySessions.reduce((sum, s) => sum + (s.caloriesBurned || 0), 0)
      setTodayBurn(burned)
      setLoading(false)
    }
    load()
  }, [])

  // Load intake entries when intakeDate changes
  useEffect(() => {
    let cancelled = false
    setIntakeLoading(true)
    FitnessDB.getCalorieIntake(intakeDate).then(entries => {
      if (!cancelled) {
        setIntakeEntries(entries || [])
        setIntakeLoading(false)
      }
    }).catch(() => {
      if (!cancelled) setIntakeLoading(false)
    })
    return () => { cancelled = true }
  }, [intakeDate])

  const totalIntake = intakeEntries.reduce((sum, e) => sum + (e.calories || 0), 0)

  function openAddForm() {
    setEditingId(null)
    setFormMealType('Other')
    setFormCalories('')
    setFormNotes('')
    setFormError('')
    setShowAddForm(true)
  }

  function openEditForm(entry) {
    setEditingId(entry.id)
    setFormMealType(entry.mealType || 'Other')
    setFormCalories(String(entry.calories))
    setFormNotes(entry.notes || '')
    setFormError('')
    setShowAddForm(true)
  }

  async function handleSaveIntake() {
    const cal = parseInt(formCalories, 10)
    if (!formCalories || isNaN(cal) || cal <= 0) {
      setFormError('Enter a valid calorie amount.')
      return
    }
    setFormSaving(true)
    setFormError('')
    try {
      if (editingId) {
        await FitnessDB.updateCalorieIntake(editingId, { mealType: formMealType, calories: cal, notes: formNotes.trim() || null })
        setIntakeEntries(prev => prev.map(e => e.id === editingId ? { ...e, mealType: formMealType, calories: cal, notes: formNotes.trim() } : e))
      } else {
        const entry = {
          id: Date.now().toString(),
          date: intakeDate,
          mealType: formMealType,
          calories: cal,
          notes: formNotes.trim(),
        }
        await FitnessDB.addCalorieIntake(entry)
        setIntakeEntries(prev => [...prev, entry])
      }
      setShowAddForm(false)
      setEditingId(null)
    } catch (err) {
      setFormError('Failed to save. Try again.')
      console.error(err)
    } finally {
      setFormSaving(false)
    }
  }

  async function handleDeleteIntake(id) {
    try {
      await FitnessDB.deleteCalorieIntake(id)
      setIntakeEntries(prev => prev.filter(e => e.id !== id))
    } catch (err) {
      console.error('deleteCalorieIntake failed:', err)
    }
  }

  const ACTIVITY_FACTORS = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725 }
  const ACTIVITY_LABELS = {
    sedentary: 'Sedentary (<1 workout/week)',
    light: 'Lightly Active (1–2×/week)',
    moderate: 'Moderately Active (3–4×/week)',
    active: 'Very Active (5+/week)',
  }

  const bmr = useMemo(() => {
    const w = parseFloat(weightKg)
    const h = parseFloat(settings.heightCm)
    const a = parseFloat(settings.age)
    if (!w || !h || !a) return null
    const sex = settings.sex || 'male'
    if (sex === 'female') return 447.593 + 9.247 * w + 3.098 * h - 4.330 * a
    return 88.362 + 13.397 * w + 4.799 * h - 5.677 * a
  }, [weightKg, settings.heightCm, settings.age, settings.sex])

  const baseTDEE = bmr && activityLevel
    ? Math.round(bmr * (ACTIVITY_FACTORS[activityLevel] || 1.55) * 0.90)
    : null

  // Dynamic target: base maintenance + today's calories burned (cut target = base - 500 + burn)
  const maintenanceTarget = baseTDEE
  const cutTarget = baseTDEE ? baseTDEE - 500 : null
  const dynamicMaintenance = baseTDEE && todayBurn > 0 ? baseTDEE + todayBurn : baseTDEE
  const dynamicCut = cutTarget && todayBurn > 0 ? cutTarget + todayBurn : cutTarget

  const missingAge = !settings.age
  const missingHeight = !settings.heightCm
  const missingWeight = !weightKg
  const missingProfile = missingAge || missingHeight || missingWeight

  const missingItems = [
    missingWeight && 'weight',
    missingAge && 'age',
    missingHeight && 'height',
  ].filter(Boolean)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

      {/* "Go to Body Info" shortcut — always visible at top */}
      {onGoToBodyInfo && (
        <button
          onClick={onGoToBodyInfo}
          style={{
            display: 'flex', alignItems: 'center', gap: 10,
            padding: '10px 14px', borderRadius: 12,
            background: 'rgba(34,211,238,0.06)', border: '1px solid rgba(34,211,238,0.2)',
            cursor: 'pointer', textAlign: 'left', width: '100%',
          }}
        >
          <span style={{ fontSize: 18 }}>⚙️</span>
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 13, color: 'var(--accent)', letterSpacing: '0.03em' }}>
            UPDATE BODY INFORMATION
          </span>
          <span style={{ marginLeft: 'auto', color: 'var(--text-muted)', fontSize: 16 }}>›</span>
        </button>
      )}

      {missingProfile && (
        <div className="card" style={{ background: 'rgba(251,191,36,0.06)', border: '1px solid rgba(251,191,36,0.25)', padding: 20 }}>
          <div style={{ fontSize: 24, marginBottom: 8, textAlign: 'center' }}>⚙️</div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 800, color: 'var(--accent)', marginBottom: 6, textAlign: 'center' }}>
            Profile Incomplete
          </div>
          <div style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 12, textAlign: 'center' }}>
            To calculate calorie targets, please add your{' '}
            <strong>{missingItems.join(', ')}</strong> in Body Information.
          </div>
          {onGoToBodyInfo && (
            <button
              onClick={onGoToBodyInfo}
              className="btn-primary"
              style={{ width: '100%', padding: '12px' }}
            >
              Go to Body Information
            </button>
          )}
        </div>
      )}

      {!missingProfile && loading && (
        <div className="card" style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 13, padding: 24 }}>
          Loading…
        </div>
      )}

      {!missingProfile && !loading && baseTDEE && (
        <>
          {/* Activity level badge */}
          <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ fontSize: 28 }}>📊</div>
            <div style={{ flex: 1 }}>
              <div style={{ color: 'var(--text-muted)', fontSize: 11, marginBottom: 2 }}>INFERRED ACTIVITY LEVEL</div>
              <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 15, color: 'var(--accent)', textTransform: 'uppercase' }}>
                {activityLevel}
              </div>
              <div style={{ color: 'var(--text-secondary)', fontSize: 12, marginTop: 1 }}>
                {ACTIVITY_LABELS[activityLevel]}
              </div>
            </div>
          </div>

          {/* Today's burn chip */}
          {todayBurn > 0 && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '10px 14px', borderRadius: 12,
              background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)',
            }}>
              <span style={{ fontSize: 20 }}>🔥</span>
              <div>
                <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 16, color: '#ef4444' }}>
                  {todayBurn} kcal burned today
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Added to your targets below
                </div>
              </div>
            </div>
          )}

          {/* Calorie targets */}
          <div className="card">
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 800, textTransform: 'uppercase', marginBottom: 4 }}>
              Today's Targets
            </div>
            <div style={{ color: 'var(--text-muted)', fontSize: 11, marginBottom: 14 }}>
              Conservative estimates · −10% safety margin applied
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', background: 'var(--surface-2)', borderRadius: 12 }}>
                <div>
                  <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 14 }}>Maintenance</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Stay at current weight</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: 'var(--accent)' }}>
                    {dynamicMaintenance} <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>kcal</span>
                  </div>
                  {todayBurn > 0 && (
                    <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{maintenanceTarget} base + {todayBurn} burn</div>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', background: 'rgba(34,197,94,0.08)', borderRadius: 12, border: '1px solid rgba(34,197,94,0.25)' }}>
                <div>
                  <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 14, color: '#22c55e' }}>Cut (−500 kcal)</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>~0.5 kg/week fat loss</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: '#22c55e' }}>
                    {dynamicCut} <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>kcal</span>
                  </div>
                  {todayBurn > 0 && (
                    <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{cutTarget} base + {todayBurn} burn</div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div style={{ color: 'var(--text-muted)', fontSize: 11, textAlign: 'center' }}>
            Targets update automatically as you log more workouts.
            All estimates intentionally conservative — actual needs may be higher.
          </div>
        </>
      )}

      {/* ── Calorie Intake Log — always visible ── */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* Header + date picker */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 800, textTransform: 'uppercase' }}>
            🍽️ Calorie Intake
          </div>
          <input
            type="date"
            value={intakeDate}
            max={todayDateKey()}
            onChange={e => { setIntakeDate(e.target.value); setShowAddForm(false); setEditingId(null) }}
            style={{
              background: 'var(--surface-2)', border: '1px solid var(--border)',
              color: 'var(--text-primary)', borderRadius: 8, padding: '4px 8px', fontSize: 12,
            }}
          />
        </div>

        {/* Total logged */}
        {totalIntake > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', background: 'rgba(251,191,36,0.08)', borderRadius: 10, border: '1px solid rgba(251,191,36,0.2)' }}>
            <span style={{ fontSize: 18 }}>🔢</span>
            <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 15 }}>
              {totalIntake} <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 400 }}>kcal logged</span>
            </span>
          </div>
        )}

        {/* Entry list */}
        {intakeLoading ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 13, textAlign: 'center', padding: '8px 0' }}>Loading…</div>
        ) : intakeEntries.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {intakeEntries.map(entry => (
              <div key={entry.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', background: 'var(--surface-2)', borderRadius: 10 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 13 }}>{entry.mealType || 'Other'}</span>
                    <span style={{ fontSize: 13, color: 'var(--accent)', fontWeight: 700 }}>{entry.calories} kcal</span>
                  </div>
                  {entry.notes ? <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{entry.notes}</div> : null}
                </div>
                <button
                  onClick={() => openEditForm(entry)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: 16, padding: '2px 4px' }}
                  aria-label="Edit entry"
                >✏️</button>
                <button
                  onClick={() => handleDeleteIntake(entry.id)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: 16, padding: '2px 4px' }}
                  aria-label="Delete entry"
                >✕</button>
              </div>
            ))}
          </div>
        ) : !showAddForm ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 12, textAlign: 'center' }}>No entries for this day.</div>
        ) : null}

        {/* Add/Edit form */}
        {showAddForm ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '12px', background: 'var(--surface-2)', borderRadius: 12, border: '1px solid var(--border)' }}>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 13, textTransform: 'uppercase' }}>
              {editingId ? 'Edit Entry' : 'Add Entry'}
            </div>

            {/* Meal type chips */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {MEAL_TYPES.map(type => (
                <button
                  key={type}
                  onClick={() => setFormMealType(type)}
                  style={{
                    padding: '5px 12px', borderRadius: 20, fontSize: 12, cursor: 'pointer',
                    border: formMealType === type ? '1px solid var(--accent)' : '1px solid var(--border)',
                    background: formMealType === type ? 'rgba(34,211,238,0.12)' : 'transparent',
                    color: formMealType === type ? 'var(--accent)' : 'var(--text-secondary)',
                    fontFamily: 'var(--font-display)', fontWeight: 700,
                  }}
                >
                  {type}
                </button>
              ))}
            </div>

            {/* Calories input */}
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>CALORIES</div>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                placeholder="e.g. 350"
                value={formCalories}
                onChange={e => setFormCalories(e.target.value)}
                style={{
                  width: '100%', padding: '10px 12px', borderRadius: 10, fontSize: 15,
                  background: 'var(--surface)', border: '1px solid var(--border)',
                  color: 'var(--text-primary)', boxSizing: 'border-box',
                }}
              />
            </div>

            {/* Notes input */}
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>NOTES (optional)</div>
              <input
                type="text"
                placeholder="e.g. Chicken salad"
                value={formNotes}
                onChange={e => setFormNotes(e.target.value)}
                style={{
                  width: '100%', padding: '10px 12px', borderRadius: 10, fontSize: 13,
                  background: 'var(--surface)', border: '1px solid var(--border)',
                  color: 'var(--text-primary)', boxSizing: 'border-box',
                }}
              />
            </div>

            {formError && <div style={{ color: '#ef4444', fontSize: 12 }}>{formError}</div>}

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                onClick={() => { setShowAddForm(false); setEditingId(null) }}
                style={{ flex: 1, padding: '10px', borderRadius: 10, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-secondary)', cursor: 'pointer', fontFamily: 'var(--font-display)', fontWeight: 700 }}
              >
                CANCEL
              </button>
              <button
                onClick={handleSaveIntake}
                disabled={formSaving}
                style={{ flex: 2, padding: '10px', borderRadius: 10, border: 'none', background: 'var(--accent)', color: '#000', cursor: 'pointer', fontFamily: 'var(--font-display)', fontWeight: 800 }}
              >
                {formSaving ? 'Saving…' : editingId ? 'UPDATE' : 'ADD'}
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={openAddForm}
            style={{
              width: '100%', padding: '11px', borderRadius: 12, border: '1.5px dashed var(--border)',
              background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer',
              fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13, letterSpacing: '0.04em',
            }}
          >
            + LOG MEAL / SNACK
          </button>
        )}
      </div>
    </div>
  )
}

// ── Tabs ──────────────────────────────────────────────────────────────────────
const TABS = ['Body', 'Charts', 'PRs', 'Photos', 'Calories']

export default function ProgressTab({ settings, updateSettings, onGoToBodyInfo }) {
  const { user } = useAuth()
  const isAdmin = user?.email === ADMIN_EMAIL
  const [active, setActive] = useState('Body')
  const [latestWeightKg, setLatestWeightKg] = useState(null)

  useEffect(() => {
    if (!isAdmin) return
    fetchBookmarkWeights().then(entries => {
      if (entries && entries.length > 0) setLatestWeightKg(entries[0].weight)
    }).catch(() => {})
  }, [isAdmin])

  const enrichedSettings = { ...settings, latestWeightKg: latestWeightKg || undefined }
  return (
    <div style={{ padding: '12px 16px' }}>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, textTransform: 'uppercase', marginBottom: 16 }}>
        Progress
      </div>
      <div className="toggle-pill" style={{ marginBottom: 20 }}>
        {TABS.map(t => (
          <button key={t} className={`toggle-pill-btn${active === t ? ' active' : ''}`} onClick={() => setActive(t)}>{t}</button>
        ))}
      </div>

      {active === 'Charts' && <ChartsDashboard />}
      {active === 'PRs' && <PRList />}
      {active === 'Photos' && <ProgressPhotos settings={enrichedSettings} />}
      {active === 'Body' && <BodyStats settings={enrichedSettings} onWeightAdded={updateSettings ? (w, unit) => {
        const weightInUnit = unit === 'lbs' ? w : w
        updateSettings({ bodyWeight: weightInUnit })
      } : undefined} />}
      {active === 'Calories' && <CaloriesTarget settings={enrichedSettings} onGoToBodyInfo={onGoToBodyInfo} />}
    </div>
  )
}
