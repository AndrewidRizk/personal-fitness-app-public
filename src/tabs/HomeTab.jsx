import { useMemo, useState, useEffect, useCallback } from 'react'
import WeeklyRing from '../components/WeeklyRing'
import FitnessDB from '../db/FitnessDB'
import { DEFAULT_EXERCISES } from '../db/exercises'

const BOOKMARK_API = 'https://personal-bookmark.vercel.app'
async function fetchLatestWeightKg() {
  try {
    const end = new Date().toISOString().slice(0, 10)
    const start = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    const res = await fetch(`${BOOKMARK_API}/api/daily-entries/range?start_date=${start}&end_date=${end}`)
    if (!res.ok) return null
    const data = await res.json()
    const obj = data.entries || data
    if (typeof obj !== 'object' || Array.isArray(obj)) return null
    const entries = Object.entries(obj)
      .map(([k, v]) => ({ k, w: parseFloat(v.weight) }))
      .filter(e => !isNaN(e.w) && e.w > 0)
      .sort((a, b) => b.k.localeCompare(a.k))
    return entries[0]?.w || null
  } catch { return null }
}

function fmtVolume(v) {
  if (v >= 1000) return (v / 1000).toFixed(1) + 'k'
  return Math.round(v).toString()
}

function fmtDuration(secs) {
  const h = Math.floor(secs / 3600)
  const m = Math.floor((secs % 3600) / 60)
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}

export default function HomeTab({ onStartWorkout, settings, onGoToProgress, refreshKey = 0 }) {
  const [summary, setSummary] = useState({ workouts: 0, volume: 0, duration: 0, days: [] })
  const [streak, setStreak] = useState(0)
  const [prs, setPrs] = useState([])
  const [recentSessions, setRecentSessions] = useState([])
  const [bestLiftWeek, setBestLiftWeek] = useState(null)
  const needsPhoto = useMemo(() => FitnessDB.needsWeeklyProgressPhoto(), [])
  const [photoBannerDismissed, setPhotoBannerDismissed] = useState(false)
  const [calorieInfo, setCalorieInfo] = useState(null) // { target, cutTarget, todayBurn }

  useEffect(() => {
    async function load() {
      // Clear stale calorie info immediately so old values never linger while reloading
      setCalorieInfo(null)

      const [, , all, sessions] = await Promise.all([
        FitnessDB.getSummary('week').then(setSummary),
        FitnessDB.getStreak().then(setStreak),
        FitnessDB.getPRs(),
        FitnessDB.getSessions(),
      ])

      // PRs
      const sorted = Object.values(all).sort((a, b) => new Date(b.date) - new Date(a.date))
      setPrs(sorted.slice(0, 3))
      const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000
      const weekPRs = sorted.filter(p => new Date(p.date).getTime() >= weekAgo)
      if (weekPRs.length > 0) setBestLiftWeek(weekPRs[0])

      // Recent sessions
      const completed = sessions.filter(s => s.completed)
      setRecentSessions(completed.slice(0, 5))

      // Calorie card: compute target if profile is complete
      if (settings.age && settings.heightCm) {
        const d = new Date()
        const todayKey = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
        const [rawLatest, level, intakeEntries] = await Promise.all([
          fetchLatestWeightKg(),
          FitnessDB.getInferredActivityLevel(),
          FitnessDB.getCalorieIntake(todayKey).catch(() => []),
        ])
        const weightKg = rawLatest || (
          settings.unit === 'kg' ? settings.bodyWeight
            : settings.bodyWeight ? +(settings.bodyWeight / 2.205).toFixed(1) : null
        )
        if (weightKg) {
          const calorieGoal = settings.calorieGoal || 'maintain'
          const tdee = FitnessDB.calcTDEE({
            weightKg, heightCm: settings.heightCm, age: settings.age,
            sex: settings.sex || 'male', activityLevel: level,
          })
          if (tdee) {
            const todaySessions = completed.filter(s => {
              const sd = new Date(s.date)
              const k = `${sd.getFullYear()}-${String(sd.getMonth()+1).padStart(2,'0')}-${String(sd.getDate()).padStart(2,'0')}`
              return k === todayKey
            })
            const todayBurn = todaySessions.reduce((sum, s) => {
              const stored = s.caloriesBurned || 0
              if (stored > 0) return sum + stored
              const estimated = FitnessDB.calcSessionBurn(s, weightKg, calorieGoal) || 0
              return sum + estimated
            }, 0)
            const todayIntake = (intakeEntries || []).reduce((sum, e) => sum + (e.calories || 0), 0)
            const maintenance = tdee + todayBurn
            const cutTarget = tdee - 500 + todayBurn
            const remaining = cutTarget - todayIntake
            setCalorieInfo({ maintenance, cutTarget, todayBurn, todayIntake, remaining })
          }
        }
      }
    }
    load()
  }, [settings, refreshKey])

  const now = new Date()
  const days = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
  const hour = now.getHours()
  const greeting = hour < 5 ? 'Still up?' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : hour < 21 ? 'Good evening' : 'Late session?'
  const greetEmoji = hour < 5 ? '🌙' : hour < 12 ? '☀️' : hour < 17 ? '💪' : hour < 21 ? '🌆' : '🌙'
  const dateStr = `${days[now.getDay()]}, ${months[now.getMonth()]} ${now.getDate()}`

  return (
    <div style={{ paddingTop: 8 }}>

      {/* Header */}
      <div style={{ padding: '20px 16px 12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 20 }}>{greetEmoji}</span>
          <div className="label-caps" style={{ fontSize: 11 }}>{greeting}</div>
        </div>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, marginTop: 2 }}>
          {dateStr}
        </div>
        {streak >= 3 && (
          <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 16 }}>🔥</span>
            <span style={{ fontFamily: 'var(--font-display)', fontSize: 13, fontWeight: 800, color: 'var(--accent)' }}>
              {streak}-day streak — keep it going!
            </span>
          </div>
        )}
      </div>

      <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>

        {/* ── PRIMARY ACTION: Start Workout ── */}
        <div>
          <button
            className="btn-primary"
            style={{ width: '100%', fontSize: 20, padding: '20px 18px' }}
            onClick={onStartWorkout}
          >
            <span style={{ fontSize: 22 }}>⚡</span> START WORKOUT
          </button>
          <div style={{ color: 'var(--text-muted)', fontSize: 12, textAlign: 'center', marginTop: 6 }}>
            Select a template or start fresh on the Workout page
          </div>
        </div>

        {/* ── STATS: Calorie target ── */}
        {calorieInfo && (() => {
          const { remaining, cutTarget, todayBurn, todayIntake, maintenance } = calorieInfo
          const overBudget = remaining < 0
          const nearLimit = remaining >= 0 && remaining < 200
          const heroColor = overBudget ? '#ef4444' : nearLimit ? '#f59e0b' : '#22c55e'
          return (
            <div className="card" style={{
              display: 'flex', alignItems: 'center', gap: 12,
              background: overBudget
                ? 'linear-gradient(135deg, rgba(239,68,68,0.07) 0%, rgba(239,68,68,0.02) 100%)'
                : nearLimit
                ? 'linear-gradient(135deg, rgba(245,158,11,0.07) 0%, rgba(245,158,11,0.02) 100%)'
                : 'linear-gradient(135deg, rgba(34,197,94,0.07) 0%, rgba(34,197,94,0.02) 100%)',
              border: `1px solid ${overBudget ? 'rgba(239,68,68,0.25)' : nearLimit ? 'rgba(245,158,11,0.25)' : 'rgba(34,197,94,0.25)'}`,
            }}>
              <span style={{ fontSize: 26, flexShrink: 0 }}>🍽️</span>
              <div style={{ flex: 1 }}>
                <div className="label-caps" style={{ color: heroColor, fontSize: 10, opacity: 0.85 }}>
                  {overBudget ? 'OVER BUDGET TODAY' : 'CALORIES REMAINING TODAY'}
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 2 }}>
                  <span style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 800, color: heroColor }}>
                    {Math.abs(remaining).toLocaleString()}
                  </span>
                  <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                    {overBudget ? 'kcal over' : 'kcal left'}
                  </span>
                </div>
                <div style={{ color: 'var(--text-muted)', fontSize: 11, marginTop: 2, display: 'flex', flexWrap: 'wrap', gap: '0 8px' }}>
                  {todayIntake > 0 && <span>🍴 {todayIntake.toLocaleString()} eaten</span>}
                  {todayBurn > 0 && <span>🔥 {todayBurn.toLocaleString()} burned</span>}
                  <span>🎯 {cutTarget.toLocaleString()} cut · {maintenance.toLocaleString()} maint</span>
                </div>
              </div>
            </div>
          )
        })()}

        {/* ── STATS: Best new PR this week ── */}
        {bestLiftWeek && (
          <div className="card" style={{
            display: 'flex', alignItems: 'center', gap: 12,
            background: 'linear-gradient(135deg, rgba(251,191,36,0.1) 0%, rgba(251,191,36,0.03) 100%)',
            border: '1px solid rgba(251,191,36,0.3)',
          }}>
            <span style={{ fontSize: 28 }}>🏆</span>
            <div style={{ flex: 1 }}>
              <div className="label-caps" style={{ color: 'var(--accent)', fontSize: 10 }}>NEW PR THIS WEEK</div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 800, textTransform: 'uppercase', marginTop: 1 }}>
                {bestLiftWeek.exerciseName}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800, color: 'var(--accent)' }}>
                {bestLiftWeek.weight}<span style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 2 }}>lbs</span>
              </div>
              <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>× {bestLiftWeek.reps} reps</div>
            </div>
          </div>
        )}

        {/* ── Weekly overview — ring + day dots + stats ── */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
            <WeeklyRing daysWorked={summary.days.length} goal={settings.weeklyGoal} />
            <div style={{ flex: 1 }}>
              <div style={{ marginBottom: 10 }}>
                <div className="label-caps" style={{ fontSize: 10 }}>THIS WEEK</div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: 'var(--text)', lineHeight: 1.1, marginTop: 2 }}>
                  {summary.days.length}
                  <span style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 600 }}>/{settings.weeklyGoal} days</span>
                </div>
                <div style={{ height: 4, background: 'var(--surface-2)', borderRadius: 4, marginTop: 6, overflow: 'hidden' }}>
                  <div style={{
                    height: '100%', borderRadius: 4,
                    width: `${Math.min(100, (summary.days.length / settings.weeklyGoal) * 100)}%`,
                    background: summary.days.length >= settings.weeklyGoal ? '#22c55e' : 'var(--accent)',
                    transition: 'width 0.4s ease',
                  }} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <MiniStat label="VOLUME" value={fmtVolume(summary.volume)} unit={settings.unit} />
                <MiniStat label="TIME" value={summary.duration > 0 ? fmtDuration(summary.duration) : '—'} />
              </div>
            </div>
          </div>
          <WeekDayStrip workedDays={summary.days} />
        </div>

        {/* ── Weekly progress photo reminder ── */}
        {needsPhoto && !photoBannerDismissed && (
          <div style={{
            background: 'rgba(251,191,36,0.1)', border: '1px solid rgba(251,191,36,0.35)',
            borderRadius: 14, padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 12,
          }}>
            <span style={{ fontSize: 28, flexShrink: 0 }}>📸</span>
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 800, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Weekly Check-in
              </div>
              <div style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 2 }}>
                Time for your weekly progress photo
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
              <button onClick={onGoToProgress} style={{ background: 'var(--accent)', color: '#000', border: 'none', borderRadius: 8, padding: '6px 12px', fontSize: 12, fontFamily: 'var(--font-display)', fontWeight: 800, cursor: 'pointer', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Add Photo
              </button>
              <button onClick={() => setPhotoBannerDismissed(true)} style={{ background: 'none', color: 'var(--text-muted)', border: 'none', fontSize: 11, cursor: 'pointer', textAlign: 'center' }}>
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* ── Empty state ── */}
        {prs.length === 0 && recentSessions.length === 0 && (
          <div className="empty-state">
            <p>No workouts yet. Hit Start Workout above to begin.</p>
          </div>
        )}

      </div>
    </div>
  )
}

// ─── Template Editor ──────────────────────────────────────────────────────────

function loadAllExerciseNames() {
  try {
    const custom = JSON.parse(localStorage.getItem('custom_exercises') || '[]')
    return [...DEFAULT_EXERCISES.map(e => e.name), ...custom.map(e => e.name)]
  } catch { return DEFAULT_EXERCISES.map(e => e.name) }
}

// exercises stored as: string | { name, supersetId }
// We normalise everything to objects internally
function toObj(ex) {
  return typeof ex === 'string' ? { name: ex, supersetId: null } : { supersetId: null, ...ex }
}

function TemplateEditor({ initial, onSave, onCancel }) {
  const [name, setName]     = useState(initial.name)
  const [exercises, setExercises] = useState(() => (initial.exercises || []).map(toObj))
  const [search, setSearch] = useState('')
  const [supersetPicking, setSupersetPicking] = useState(null) // index we're pairing

  const allNames = loadAllExerciseNames()
  const selectedNames = new Set(exercises.map(e => e.name))

  const filtered = search.trim()
    ? allNames.filter(n => n.toLowerCase().includes(search.toLowerCase()))
    : allNames

  function toggleExercise(exName) {
    if (selectedNames.has(exName)) {
      // Remove — if it had a supersetId, clean up partner if alone
      setExercises(prev => {
        const target = prev.find(e => e.name === exName)
        let next = prev.filter(e => e.name !== exName)
        if (target?.supersetId) {
          const partners = next.filter(e => e.supersetId === target.supersetId)
          if (partners.length === 1) next = next.map(e => e.supersetId === target.supersetId ? { ...e, supersetId: null } : e)
        }
        return next
      })
    } else {
      if (supersetPicking !== null) {
        // Add and immediately pair with the source exercise
        setExercises(prev => {
          const ssId = prev[supersetPicking]?.supersetId || Date.now().toString()
          const updated = prev.map((e, i) => i === supersetPicking ? { ...e, supersetId: ssId } : e)
          return [...updated, { name: exName, supersetId: ssId }]
        })
        setSupersetPicking(null)
      } else {
        setExercises(prev => [...prev, { name: exName, supersetId: null }])
      }
    }
  }

  function moveUp(i) {
    if (i === 0) return
    const next = [...exercises]; [next[i-1], next[i]] = [next[i], next[i-1]]; setExercises(next)
  }
  function moveDown(i) {
    if (i === exercises.length - 1) return
    const next = [...exercises]; [next[i], next[i+1]] = [next[i+1], next[i]]; setExercises(next)
  }
  function pairAsSuperset(i) { setSupersetPicking(i) }
  function unlinkSuperset(i) {
    setExercises(prev => {
      const target = prev[i]
      if (!target.supersetId) return prev
      let next = prev.map((e, idx) => idx === i ? { ...e, supersetId: null } : e)
      const remaining = next.filter(e => e.supersetId === target.supersetId)
      if (remaining.length === 1) next = next.map(e => e.supersetId === target.supersetId ? { ...e, supersetId: null } : e)
      return next
    })
  }

  // Group for display: collect superset groups
  function buildGroups(exs) {
    const seen = new Set()
    const groups = []
    exs.forEach((ex, i) => {
      if (seen.has(i)) return
      seen.add(i)
      if (ex.supersetId) {
        const partners = exs.map((e, j) => ({ e, j })).filter(({ e, j }) => !seen.has(j) && e.supersetId === ex.supersetId)
        partners.forEach(({ j }) => seen.add(j))
        groups.push({ type: 'superset', indices: [i, ...partners.map(p => p.j)] })
      } else {
        groups.push({ type: 'single', index: i })
      }
    })
    return groups
  }

  const groups = buildGroups(exercises)

  return (
    <div className="app-safe-fullscreen" style={{ zIndex: 500, overflowY: 'auto' }}>
      {/* Header */}
      <div className="app-safe-fullscreen-header">
        <button onClick={onCancel} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 22, cursor: 'pointer', padding: 4 }}>✕</button>
        <div style={{ flex: 1, fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800, textTransform: 'uppercase' }}>
          {initial.name ? 'Edit Template' : 'New Template'}
        </div>
        <button
          onClick={() => name.trim() && onSave({ name: name.trim(), exercises })}
          disabled={!name.trim() || exercises.length === 0}
          className="btn-primary" style={{ padding: '8px 18px', fontSize: 13 }}
        >SAVE</button>
      </div>

      <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Name */}
        <div>
          <div className="label-caps" style={{ marginBottom: 6 }}>TEMPLATE NAME</div>
          <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Pull Back and Arms"
            style={{ width: '100%', boxSizing: 'border-box' }} autoFocus />
        </div>

        {/* Superset-pick instruction */}
        {supersetPicking !== null && (
          <div style={{ background: 'rgba(251,191,36,0.1)', border: '1px solid rgba(251,191,36,0.4)', borderRadius: 12, padding: '10px 14px', fontSize: 13, color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span>⚡ Now pick the exercise to superset with <b>{exercises[supersetPicking]?.name}</b></span>
            <button onClick={() => setSupersetPicking(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 18 }}>✕</button>
          </div>
        )}

        {/* Selected exercises */}
        {exercises.length > 0 && (
          <div>
            <div className="label-caps" style={{ marginBottom: 6 }}>SELECTED ({exercises.length})</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {groups.map((group, gi) => {
                if (group.type === 'superset') {
                  return (
                    <div key={gi} style={{ border: '2px solid rgba(251,191,36,0.5)', borderRadius: 12, overflow: 'hidden' }}>
                      <div style={{ background: 'rgba(251,191,36,0.08)', padding: '5px 10px', fontSize: 11, fontFamily: 'var(--font-display)', fontWeight: 800, color: 'var(--accent)', letterSpacing: '0.06em' }}>
                        ⚡ SUPERSET
                      </div>
                      {group.indices.map((idx, li) => (
                        <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--surface)', padding: '8px 12px', borderTop: li > 0 ? '1px solid var(--border)' : 'none' }}>
                          <span style={{ fontFamily: 'var(--font-display)', fontSize: 12, fontWeight: 800, background: 'var(--accent)', color: '#000', borderRadius: 4, padding: '1px 6px' }}>{String.fromCharCode(65+li)}</span>
                          <div style={{ flex: 1, fontFamily: 'var(--font-display)', fontSize: 14, fontWeight: 700 }}>{exercises[idx].name}</div>
                          <button onClick={() => unlinkSuperset(idx)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 14, padding: '2px 4px' }} title="Remove from superset">⛓️</button>
                          <button onClick={() => moveUp(idx)} disabled={idx === 0} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 16, padding: '2px 4px' }}>↑</button>
                          <button onClick={() => moveDown(idx)} disabled={idx === exercises.length - 1} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 16, padding: '2px 4px' }}>↓</button>
                          <button onClick={() => toggleExercise(exercises[idx].name)} style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', fontSize: 18, padding: '2px 4px' }}>×</button>
                        </div>
                      ))}
                    </div>
                  )
                }
                const idx = group.index
                const ex = exercises[idx]
                return (
                  <div key={gi} style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--surface)', borderRadius: 10, padding: '8px 12px', border: '1px solid var(--accent)' }}>
                    <div style={{ flex: 1, fontFamily: 'var(--font-display)', fontSize: 14, fontWeight: 700 }}>{ex.name}</div>
                    <button onClick={() => pairAsSuperset(idx)}
                      style={{ background: 'none', border: '1px dashed rgba(251,191,36,0.5)', borderRadius: 6, color: 'var(--accent)', cursor: 'pointer', fontSize: 11, padding: '2px 7px', fontFamily: 'var(--font-display)', fontWeight: 700 }}
                      title="Pair as superset">⚡</button>
                    <button onClick={() => moveUp(idx)} disabled={idx === 0} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 16, padding: '2px 4px' }}>↑</button>
                    <button onClick={() => moveDown(idx)} disabled={idx === exercises.length - 1} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 16, padding: '2px 4px' }}>↓</button>
                    <button onClick={() => toggleExercise(ex.name)} style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', fontSize: 18, padding: '2px 4px' }}>×</button>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Exercise picker */}
        <div>
          <div className="label-caps" style={{ marginBottom: 6 }}>
            {supersetPicking !== null ? '⚡ PICK SUPERSET PARTNER' : 'ADD EXERCISES'}
          </div>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search exercises..."
            style={{ width: '100%', boxSizing: 'border-box', marginBottom: 8 }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 300, overflowY: 'auto' }}>
            {filtered.map(exName => {
              const selected = selectedNames.has(exName)
              // In superset-pick mode, only show unselected exercises
              if (supersetPicking !== null && selected) return null
              return (
                <button key={exName} onClick={() => toggleExercise(exName)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    background: selected ? 'rgba(251,191,36,0.1)' : 'var(--surface)',
                    border: `1px solid ${selected ? 'var(--accent)' : 'var(--border)'}`,
                    borderRadius: 10, padding: '10px 12px', cursor: 'pointer', textAlign: 'left',
                  }}
                >
                  <span style={{ fontSize: 16, color: supersetPicking !== null ? 'var(--accent)' : selected ? 'var(--accent)' : 'var(--text-muted)' }}>
                    {supersetPicking !== null ? '⚡' : selected ? '✓' : '+'}
                  </span>
                  <span style={{ fontFamily: 'var(--font-display)', fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>{exName}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

function MiniStat({ label, value, unit }) {
  return (
    <div style={{ background: 'var(--surface-2)', borderRadius: 8, padding: '7px 10px' }}>
      <div className="label-caps" style={{ fontSize: 9, marginBottom: 2 }}>{label}</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 3 }}>
        <span style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 800 }}>{value}</span>
        {unit && <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>{unit}</span>}
      </div>
    </div>
  )
}

const WEEK_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

function WeekDayStrip({ workedDays }) {
  // workedDays is an array of date strings YYYY-MM-DD
  const worked = new Set(workedDays)
  const today = new Date()
  // Build Mon–Sun of current week (Sun=0)
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today)
    d.setDate(today.getDate() - today.getDay() + i)
    return d
  })
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4 }}>
      {days.map((d, i) => {
        const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
        const isToday = d.toDateString() === today.toDateString()
        const didWork = worked.has(key)
        const isPast = d < today && !isToday
        return (
          <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <div style={{ fontSize: 10, color: isToday ? 'var(--accent)' : 'var(--text-muted)', fontFamily: 'var(--font-display)', fontWeight: 700 }}>
              {WEEK_LABELS[i]}
            </div>
            <div style={{
              width: 28, height: 28, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: didWork ? 'var(--accent)' : isToday ? 'rgba(251,191,36,0.15)' : 'var(--surface-2)',
              border: isToday && !didWork ? '1.5px solid var(--accent)' : 'none',
              fontSize: 14,
            }}>
              {didWork ? '✓' : isPast ? '' : isToday ? '' : ''}
            </div>
          </div>
        )
      })}
    </div>
  )
}
