import { useState, useEffect, useMemo } from 'react'
import FitnessDB from '../db/FitnessDB'
import { DEFAULT_EXERCISES } from '../db/exercises'
import BottomSheet from '../components/BottomSheet'
import { getSessionIcons, MuscleIconRow, IconPickerSheet } from './WorkoutTab'

// Returns map of exerciseId → minutes (null if no timestamp data)
function calcExerciseDurations(exercises, endTimeMs) {
  const blocks = []
  const seen = new Set()
  for (const ex of exercises) {
    if (seen.has(ex.id)) continue
    seen.add(ex.id)
    if (ex.supersetId) {
      const group = exercises.filter(e => e.supersetId === ex.supersetId)
      group.forEach(e => seen.add(e.id))
      blocks.push({ key: ex.supersetId, exIds: group.map(e => e.id) })
    } else {
      blocks.push({ key: ex.id, exIds: [ex.id] })
    }
  }
  function blockStart(block) {
    let earliest = null
    for (const exId of block.exIds) {
      const ex = exercises.find(e => e.id === exId)
      for (const s of ex?.sets || []) {
        if (s.loggedAt && (earliest === null || s.loggedAt < earliest)) earliest = s.loggedAt
      }
    }
    return earliest
  }
  const starts = blocks.map(b => ({ ...b, start: blockStart(b) }))
  const durations = {}
  for (let i = 0; i < starts.length; i++) {
    const cur = starts[i]
    if (cur.start === null) { for (const id of cur.exIds) durations[id] = null; continue }
    let end = null
    for (let j = i + 1; j < starts.length; j++) {
      if (starts[j].start !== null) { end = starts[j].start; break }
    }
    if (end === null && endTimeMs) end = endTimeMs
    const mins = end !== null ? Math.round((end - cur.start) / 60000) : null
    for (const id of cur.exIds) durations[id] = mins
  }
  return durations
}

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

const SPORT_EMOJI = {
  gym: '🏋️', running: '🏃', walking: '🚶', volleyball: '🏐',
  tennis: '🎾', 'ping-pong': '🏓', other: '⚡',
}

function fmtDuration(secs) {
  if (!secs) return null
  const h = Math.floor(secs / 3600)
  const m = Math.floor((secs % 3600) / 60)
  const s = secs % 60
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${s}s`
  return `${s}s`
}

function fmtDate(iso) {
  if (!iso) return ''
  // Parse as local time to avoid UTC offset shifting the date
  const [y, m, d] = (iso.slice(0, 10)).split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

function fmtDateLong(iso) {
  if (!iso) return ''
  const [y, m, d] = (iso.slice(0, 10)).split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
}

function sportLabel(sport) {
  return (sport || 'gym').replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
}

// Convert any date string/object to a local YYYY-MM-DD key (timezone-safe).
// Supabase returns ISO strings like "2026-05-10T..." — slicing the first 10 chars
// avoids UTC parsing which would shift the date back by the local timezone offset.
function toLocalDateKey(dateVal) {
  if (!dateVal) return null
  if (typeof dateVal === 'string' && dateVal.length >= 10) return dateVal.slice(0, 10)
  const d = new Date(dateVal)
  if (isNaN(d)) return null
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

// ── Calendar heatmap ──────────────────────────────────────────────────────────
function resolveExerciseMuscle(exercise) {
  if (exercise?.muscle) return exercise.muscle
  return DEFAULT_EXERCISES.find(item => item.name === exercise?.name)?.muscle || ''
}

function getGymFocusBreakdown(session) {
  const duration = session.duration || 0
  const exercises = session.exercises || []
  const weights = new Map()

  for (const exercise of exercises) {
    const muscle = resolveExerciseMuscle(exercise)
    if (!muscle) continue
    const setCount = (exercise.sets || []).length
    weights.set(muscle, (weights.get(muscle) || 0) + (setCount > 0 ? setCount : 1))
  }

  const totalWeight = [...weights.values()].reduce((sum, value) => sum + value, 0)
  if (totalWeight === 0) return []

  return [...weights.entries()].map(([label, weight]) => ({
    kind: 'muscle',
    label,
    seconds: duration > 0 ? (duration * weight) / totalWeight : 0,
  }))
}

function buildDaySummary(daySessions) {
  let totalSeconds = 0
  let hasMissingDuration = false
  let gymSeconds = 0
  const muscleTotals = new Map()
  const sportTotals = new Map()

  for (const session of daySessions) {
    const duration = session.duration || 0
    totalSeconds += duration
    if (duration <= 0) hasMissingDuration = true

    if ((session.sport || 'gym') === 'gym') {
      gymSeconds += duration
      for (const focus of getGymFocusBreakdown(session)) {
        const existing = muscleTotals.get(focus.label) || { ...focus, seconds: 0 }
        existing.seconds += focus.seconds
        muscleTotals.set(focus.label, existing)
      }
      continue
    }

    const label = session.sport === 'other' && session.name
      ? session.name.trim()
      : sportLabel(session.sport)
    const existing = sportTotals.get(label) || {
      kind: 'sport',
      label,
      seconds: 0,
      isWalking: (session.sport || '').toLowerCase() === 'walking',
    }
    existing.seconds += duration
    sportTotals.set(label, existing)
  }

  const topMuscle = [...muscleTotals.values()]
    .sort((a, b) => b.seconds - a.seconds || a.label.localeCompare(b.label))[0] || null

  const nonWalkingSports = [...sportTotals.values()]
    .filter(item => !item.isWalking)
    .sort((a, b) => b.seconds - a.seconds || a.label.localeCompare(b.label))
  const walkingOnlySport = [...sportTotals.values()]
    .filter(item => item.isWalking)
    .sort((a, b) => b.seconds - a.seconds || a.label.localeCompare(b.label))[0] || null
  const topSport = nonWalkingSports[0] || null

  let dominantFocus = null
  if (gymSeconds > 0) {
    dominantFocus = topMuscle || { kind: 'sport', label: 'Gym', seconds: gymSeconds }
    if (topSport && topSport.seconds > gymSeconds * 1.5) {
      dominantFocus = { kind: 'sport', label: topSport.label, seconds: topSport.seconds }
    }
  } else if (topSport) {
    dominantFocus = { kind: 'sport', label: topSport.label, seconds: topSport.seconds }
  } else if (walkingOnlySport) {
    dominantFocus = { kind: 'sport', label: walkingOnlySport.label, seconds: walkingOnlySport.seconds }
  }

  return {
    totalSeconds,
    totalHours: totalSeconds / 3600,
    hasMissingDuration,
    dominantFocus,
  }
}

function getDayIntensity(summary) {
  if (!summary) return { background: 'var(--surface-2)', border: '1px solid transparent', numberColor: 'var(--text-muted)' }
  if (summary.totalHours >= 2) {
    return { background: 'rgba(251,191,36,0.88)', border: '1px solid rgba(251,191,36,0.98)', numberColor: '#111111' }
  }
  if (summary.totalHours >= 1) {
    return { background: 'rgba(251,191,36,0.58)', border: '1px solid rgba(251,191,36,0.75)', numberColor: '#111111' }
  }
  if (summary.totalHours > 0 || summary.hasMissingDuration) {
    return { background: 'rgba(251,191,36,0.28)', border: '1px solid rgba(251,191,36,0.44)', numberColor: 'var(--text)' }
  }
  return { background: 'var(--surface-2)', border: '1px solid transparent', numberColor: 'var(--text-muted)' }
}

function FocusIcon({ focus, size = 18 }) {
  if (!focus) return null
  if (focus.kind === 'muscle') {
    return <MuscleIconRow icons={[focus.label]} size={size} />
  }
  return <span style={{ fontSize: size, lineHeight: 1 }}>{SPORT_EMOJI[focus.label.toLowerCase()] || '⚡'}</span>
}

function CalendarHeatmap({ sessions, onDayClick }) {
  const now = new Date()
  const [viewYear, setViewYear] = useState(now.getFullYear())
  const [viewMonth, setViewMonth] = useState(now.getMonth())

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
  const firstDow = new Date(viewYear, viewMonth, 1).getDay()

  // Build map: localDateKey → [session, ...]
  const byDay = {}
  for (const s of sessions) {
    const key = toLocalDateKey(s.date)
    if (!key) continue
    if (!byDay[key]) byDay[key] = []
    byDay[key].push(s)
  }
  const daySummaries = Object.fromEntries(
    Object.entries(byDay).map(([key, daySessions]) => [key, buildDaySummary(daySessions)]),
  )

  const cells = []
  for (let i = 0; i < firstDow; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)

  const monthStr = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const todayKey = toLocalDateKey(now)

  function prevMonth() {
    if (viewMonth === 0) { setViewYear(y => y - 1); setViewMonth(11) }
    else setViewMonth(m => m - 1)
  }
  function nextMonth() {
    // Don't allow navigating past current month
    const isCurrentMonth = viewYear === now.getFullYear() && viewMonth === now.getMonth()
    if (isCurrentMonth) return
    if (viewMonth === 11) { setViewYear(y => y + 1); setViewMonth(0) }
    else setViewMonth(m => m + 1)
  }
  const isCurrentMonth = viewYear === now.getFullYear() && viewMonth === now.getMonth()

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      {/* Month header with nav */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <button onClick={prevMonth} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 20, padding: '4px 8px' }} aria-label="Previous month">‹</button>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 800, textTransform: 'uppercase' }}>
          {monthStr}
        </div>
        <button onClick={nextMonth} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 20, padding: '4px 8px', color: isCurrentMonth ? 'var(--border)' : 'var(--text-secondary)', pointerEvents: isCurrentMonth ? 'none' : 'auto' }} aria-label="Next month">›</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
        {['S','M','T','W','T','F','S'].map((d,i) => (
          <div key={i} style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 11, fontWeight: 600, paddingBottom: 4 }}>{d}</div>
        ))}
        {cells.map((day, i) => {
          if (!day) return <div key={`e${i}`} />
          const key = `${viewYear}-${String(viewMonth+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`
          const daySessions = byDay[key] || []
          const count = daySessions.length
          const summary = daySummaries[key] || null
          const intensity = getDayIntensity(summary)
          const isToday = key === todayKey
          return (
            <button
              key={key}
              onClick={() => count > 0 && onDayClick(key, daySessions)}
              style={{
                aspectRatio: '1', borderRadius: 10,
                background: intensity.background,
                border: isToday ? '2px solid var(--accent)' : intensity.border,
                cursor: count > 0 ? 'pointer' : 'default',
                padding: 6,
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
              }}
              aria-label={count > 0 ? `${day}: ${summary?.totalHours?.toFixed(1) || '0.0'} training hours` : String(day)}
            >
              <div style={{ minHeight: 18 }}>
                {summary?.dominantFocus && <FocusIcon focus={summary.dominantFocus} size={16} />}
              </div>
              <span style={{ alignSelf: 'flex-end', fontSize: 11, color: intensity.numberColor, fontWeight: count > 0 ? 800 : 400 }}>
                {day}
              </span>
            </button>
          )
        })}
      </div>
      <div style={{ color: 'var(--text-muted)', fontSize: 11, textAlign: 'center', marginTop: 10 }}>
        Highlights reflect total hours trained. Tap a day to see the breakdown.
      </div>
    </div>
  )
}

// ── Day workouts sheet ────────────────────────────────────────────────────────
function DaySheet({ dateKey, daySessions, onClose, onSelectSession }) {
  const displayDate = new Date(dateKey + 'T00:00:00').toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric',
  })
  const summary = buildDaySummary(daySessions)

  // Total kcal burned across all sessions that day (stored value only)
  const totalKcal = daySessions.reduce((sum, s) => sum + (s.caloriesBurned || 0), 0)

  return (
    <BottomSheet onClose={onClose}>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800, textTransform: 'uppercase', marginBottom: 4 }}>
          {displayDate}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10, flexWrap: 'wrap' }}>
          <div style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
            {daySessions.length} workout{daySessions.length !== 1 ? 's' : ''}
          </div>
          {summary.dominantFocus && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--surface-2)', borderRadius: 999, padding: '5px 10px' }}>
              <FocusIcon focus={summary.dominantFocus} size={18} />
              <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 12, color: 'var(--text)' }}>
                {summary.dominantFocus.label}
              </span>
            </div>
          )}
          {summary.totalSeconds > 0 && (
            <div style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
              ⏱ {fmtDuration(summary.totalSeconds)}
            </div>
          )}
          {totalKcal > 0 && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 5,
              background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)',
              borderRadius: 20, padding: '3px 10px',
            }}>
              <span style={{ fontSize: 13 }}>🔥</span>
              <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 14, color: '#ef4444' }}>
                {totalKcal.toLocaleString()} kcal
              </span>
              <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>total</span>
            </div>
          )}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {daySessions.map(s => {
            const sport = s.sport || 'gym'
            const isGym = sport === 'gym'
            const isRunWalk = sport === 'running' || sport === 'walking'
            const vol = FitnessDB.calcVolume(s)
            const totalSets = (s.exercises || []).reduce((a, e) => a + (e.sets || []).length, 0)
            const sessionIcons = getSessionIcons(s)
            return (
              <button
                key={s.id}
                onClick={() => { onClose(); onSelectSession(s) }}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  background: 'var(--surface)', border: '1px solid var(--border)',
                  borderRadius: 12, padding: '12px 14px', cursor: 'pointer', textAlign: 'left', width: '100%',
                }}
              >
                {sessionIcons.length > 0
                  ? <MuscleIconRow icons={sessionIcons} size={24} />
                  : <span style={{ fontSize: 24, flexShrink: 0 }}>{SPORT_EMOJI[sport] || '⚡'}</span>
                }
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 800, textTransform: 'uppercase', color: 'var(--text)', marginBottom: 3 }}>
                    {s.name || sportLabel(sport)}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {fmtDuration(s.duration) && (
                      <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>⏱ {fmtDuration(s.duration)}</span>
                    )}
                    {isGym && vol > 0 && (
                      <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>📦 {Math.round(vol).toLocaleString()} lbs</span>
                    )}
                    {isGym && totalSets > 0 && (
                      <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>{totalSets} sets</span>
                    )}
                    {isRunWalk && s.distance > 0 && (
                      <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>📍 {Number(s.distance).toFixed(2)} {s.distanceUnit || 'km'}</span>
                    )}
                    {sport === 'walking' && s.steps > 0 && (
                      <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>👣 {s.steps.toLocaleString()} steps</span>
                    )}
                    {s.caloriesBurned > 0 && (
                      <span style={{ color: '#ef4444', fontSize: 12 }}>🔥 {s.caloriesBurned} kcal</span>
                    )}
                  </div>
                  {isGym && (s.exercises || []).length > 0 && (
                    <div style={{ color: 'var(--text-secondary)', fontSize: 11, marginTop: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {s.exercises.map(e => e.name).join(' · ')}
                    </div>
                  )}
                </div>
                <span style={{ color: 'var(--text-muted)', fontSize: 18, flexShrink: 0 }}>›</span>
              </button>
            )
          })}
        </div>
    </BottomSheet>
  )
}

function Chip({ label, value }) {
  if (!value) return null
  return (
    <div style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      background: 'var(--surface-2)', borderRadius: 20,
      padding: '3px 10px', fontSize: 12,
    }}>
      <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>{label}</span>
      <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, color: 'var(--text)' }}>{value}</span>
    </div>
  )
}

function StatBlock({ label, value, sub }) {
  return (
    <div style={{ textAlign: 'center', flex: 1 }}>
      <div style={{ color: 'var(--text-muted)', fontSize: 10, fontFamily: 'var(--font-display)', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', marginBottom: 2 }}>{label}</div>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800, color: 'var(--accent)' }}>{value}</div>
      {sub && <div style={{ color: 'var(--text-muted)', fontSize: 11, marginTop: 1 }}>{sub}</div>}
    </div>
  )
}

// ── Exercise grouping helper ─────────────────────────────────────────────────
function groupExercises(exercises) {
  const seen = new Set()
  const list = []
  for (const ex of exercises) {
    if (seen.has(ex.id || ex.name)) continue
    seen.add(ex.id || ex.name)
    if (ex.supersetId) {
      const group = exercises.filter(e => e.supersetId === ex.supersetId)
      group.forEach(e => seen.add(e.id || e.name))
      list.push({ type: 'superset', id: ex.supersetId, exercises: group })
    } else {
      list.push({ type: 'single', exercise: ex })
    }
  }
  return list
}

function SetRows({ sets }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {sets.map((set, i) => (
        <div key={set.id || i}>
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            padding: '9px 12px', background: 'var(--surface-2)', borderRadius: 8,
          }}>
            <span style={{ color: 'var(--text-muted)', fontSize: 13, minWidth: 48 }}>Set {i + 1}</span>
            <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 15, color: 'var(--text)' }}>
              {set.isBodyweight
                ? `BW${set.weight > 0 ? ` +${set.weight}${set.unit || 'lbs'}` : ''}`
                : `${set.weight} ${set.unit || 'lbs'}`}
            </span>
            <span style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
              {set.seconds != null && set.seconds > 0
                ? <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, color: 'var(--text)' }}>{set.seconds}s</span>
                : <>× <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, color: 'var(--text)' }}>{set.reps}</span> reps</>}
            </span>
          </div>
          {(set.drops || []).map((drop, di) => (
            <div key={di} style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '6px 12px 6px 24px',
              background: 'rgba(251,191,36,0.06)',
              borderLeft: '2px solid rgba(251,191,36,0.35)',
              borderRadius: '0 6px 6px 0', marginTop: 1,
            }}>
              <span style={{ color: 'var(--accent)', fontSize: 11, fontFamily: 'var(--font-display)', fontWeight: 800, minWidth: 48 }}>↓ DROP {di + 1}</span>
              <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 14, color: 'var(--text-secondary)' }}>
                {drop.weight} {drop.unit || 'lbs'}
              </span>
              <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
                × <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, color: 'var(--text-secondary)' }}>{drop.reps}</span> reps
              </span>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

function ExerciseSetList({ ex, label, duration }) {
  const exVol = (ex.sets || []).reduce((a, s) => a + (s.weight || 0) * (s.reps || 0), 0)
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {label && (
            <span style={{
              fontFamily: 'var(--font-display)', fontSize: 11, fontWeight: 800,
              background: 'var(--accent)', color: '#000',
              borderRadius: 4, padding: '1px 6px', letterSpacing: '0.05em',
            }}>{label}</span>
          )}
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 800, textTransform: 'uppercase', color: 'var(--text)' }}>
            {ex.name}
          </div>
          {ex.label && (
            <span style={{
              fontSize: 11, padding: '1px 6px', borderRadius: 6,
              background: 'rgba(34,211,238,0.1)', color: '#22d3ee',
              border: '1px solid rgba(34,211,238,0.25)',
              fontFamily: 'var(--font-mono, monospace)',
            }}>{ex.label}</span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {duration > 0 && (
            <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>⏱ {duration}m</span>
          )}
          {exVol > 0 && <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>{Math.round(exVol).toLocaleString()} lbs</div>}
        </div>
      </div>
      {(ex.sets || []).length === 0
        ? <div style={{ color: 'var(--text-muted)', fontSize: 12, fontStyle: 'italic' }}>No sets logged</div>
        : <SetRows sets={ex.sets} />
      }
    </div>
  )
}

// ── Exercise editor for history workouts ─────────────────────────────────────
function WorkoutExerciseEditor({ session, settings = {}, onSave, onCancel }) {
  const unit = settings.unit || 'lbs'
  const [exercises, setExercises] = useState(() =>
    (session.exercises || []).map(ex => ({
      ...ex,
      id: ex.id || Date.now().toString() + Math.random(),
      sets: (ex.sets || []).map(s => ({
        ...s,
        id: s.id || Date.now().toString() + Math.random(),
      })),
    }))
  )
  const [showExSearch, setShowExSearch] = useState(false)
  const [exSearch, setExSearch] = useState('')
  const [saving, setSaving] = useState(false)

  const allExerciseNames = useMemo(() => {
    try {
      const custom = JSON.parse(localStorage.getItem('custom_exercises') || '[]')
      return [...DEFAULT_EXERCISES.map(e => e.name), ...custom.map(e => e.name)]
    } catch { return DEFAULT_EXERCISES.map(e => e.name) }
  }, [])

  const filteredExNames = exSearch.trim()
    ? allExerciseNames.filter(n => n.toLowerCase().includes(exSearch.toLowerCase()))
    : allExerciseNames.slice(0, 30)

  function addExercise(name) {
    const def = DEFAULT_EXERCISES.find(e => e.name === name)
    setExercises(prev => [
      ...prev,
      {
        id: Date.now().toString() + Math.random(),
        name,
        muscle: def?.muscle || '',
        weightMode: def?.defaultMode || 'barbell',
        label: '',
        supersetId: null,
        sets: [],
      },
    ])
    setShowExSearch(false)
    setExSearch('')
  }

  function removeExercise(exId) {
    setExercises(prev => prev.filter(e => e.id !== exId))
  }

  function addSet(exId) {
    setExercises(prev => prev.map(ex => {
      if (ex.id !== exId) return ex
      const lastSet = ex.sets[ex.sets.length - 1]
      return {
        ...ex,
        sets: [
          ...ex.sets,
          {
            id: Date.now().toString() + Math.random(),
            weight: lastSet?.weight || 0,
            reps: lastSet?.reps || 10,
            unit,
            isBodyweight: ex.weightMode === 'bodyweight',
            drops: [],
          },
        ],
      }
    }))
  }

  function removeSet(exId, setId) {
    setExercises(prev => prev.map(ex => {
      if (ex.id !== exId) return ex
      return { ...ex, sets: ex.sets.filter(s => s.id !== setId) }
    }))
  }

  function updateSet(exId, setId, field, value) {
    setExercises(prev => prev.map(ex => {
      if (ex.id !== exId) return ex
      return {
        ...ex,
        sets: ex.sets.map(s => s.id !== setId ? s : { ...s, [field]: value }),
      }
    }))
  }

  function updateExerciseLabel(exId, label) {
    setExercises(prev => prev.map(ex => ex.id !== exId ? ex : { ...ex, label }))
  }

  async function handleSave() {
    setSaving(true)
    try {
      await onSave(exercises)
    } finally {
      setSaving(false)
    }
  }

  const WEIGHT_MODES = ['barbell', 'dumbbell', 'direct', 'machine', 'bodyweight']

  return (
    <div className="app-safe-fullscreen" style={{ overflowY: 'auto' }}>
      {/* Header */}
      <div className="app-safe-fullscreen-header">
        <button onClick={onCancel} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 22, cursor: 'pointer', padding: 4 }}>✕</button>
        <div style={{ flex: 1, fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 800, textTransform: 'uppercase' }}>
          Edit Exercises
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="btn-primary"
          style={{ padding: '8px 18px', fontSize: 13 }}
        >
          {saving ? 'SAVING…' : 'SAVE'}
        </button>
      </div>

      <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {exercises.map((ex, ei) => (
          <div key={ex.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {/* Exercise header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ flex: 1, fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 800, textTransform: 'uppercase' }}>
                {ex.name}
              </div>
              <button
                onClick={() => removeExercise(ex.id)}
                style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', fontSize: 18, padding: '2px 4px' }}
              >✕</button>
            </div>

            {/* Label / variation */}
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: 11, marginBottom: 4 }}>LABEL / VARIATION (optional)</div>
              <input
                type="text"
                placeholder="e.g. close grip, pause reps…"
                value={ex.label || ''}
                onChange={e => updateExerciseLabel(ex.id, e.target.value)}
                style={{ width: '100%', boxSizing: 'border-box', fontSize: 13 }}
              />
            </div>

            {/* Weight mode */}
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: 11, marginBottom: 4 }}>WEIGHT MODE</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {WEIGHT_MODES.map(mode => (
                  <button
                    key={mode}
                    onClick={() => setExercises(prev => prev.map(e => e.id !== ex.id ? e : { ...e, weightMode: mode }))}
                    style={{
                      padding: '4px 10px', borderRadius: 8, fontSize: 11, cursor: 'pointer',
                      fontFamily: 'var(--font-display)', fontWeight: 700,
                      background: ex.weightMode === mode ? 'var(--accent)' : 'var(--surface-2)',
                      color: ex.weightMode === mode ? '#000' : 'var(--text-muted)',
                      border: 'none',
                    }}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            {/* Sets */}
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: 11, marginBottom: 6 }}>SETS</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {ex.sets.map((s, si) => (
                  <div key={s.id} style={{ display: 'flex', gap: 8, alignItems: 'center', background: 'var(--surface-2)', borderRadius: 8, padding: '8px 10px' }}>
                    <span style={{ color: 'var(--text-muted)', fontSize: 12, minWidth: 40 }}>Set {si + 1}</span>
                    {ex.weightMode !== 'bodyweight' ? (
                      <input
                        type="number"
                        placeholder={`wt (${unit})`}
                        value={s.weight || ''}
                        onChange={e => updateSet(ex.id, s.id, 'weight', parseFloat(e.target.value) || 0)}
                        style={{ width: 70, fontSize: 13, padding: '4px 6px' }}
                        min="0"
                      />
                    ) : (
                      <span style={{ color: 'var(--text-muted)', fontSize: 12, width: 70 }}>BW</span>
                    )}
                    <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>×</span>
                    <input
                      type="number"
                      placeholder="reps"
                      value={s.reps || ''}
                      onChange={e => updateSet(ex.id, s.id, 'reps', parseInt(e.target.value) || 0)}
                      style={{ width: 60, fontSize: 13, padding: '4px 6px' }}
                      min="0"
                    />
                    <button
                      onClick={() => removeSet(ex.id, s.id)}
                      style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', fontSize: 16, padding: '2px 4px', marginLeft: 'auto' }}
                    >✕</button>
                  </div>
                ))}
                <button
                  onClick={() => addSet(ex.id)}
                  style={{
                    background: 'rgba(34,211,238,0.08)', border: '1px dashed rgba(34,211,238,0.3)',
                    borderRadius: 8, padding: '8px', color: 'var(--accent)',
                    fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 12,
                    cursor: 'pointer', textAlign: 'center',
                  }}
                >
                  + ADD SET
                </button>
              </div>
            </div>
          </div>
        ))}

        {/* Add exercise */}
        {!showExSearch ? (
          <button
            onClick={() => setShowExSearch(true)}
            style={{
              padding: '14px', borderRadius: 12, textAlign: 'center',
              background: 'rgba(34,211,238,0.06)', border: '1px dashed rgba(34,211,238,0.3)',
              color: 'var(--accent)', fontFamily: 'var(--font-display)', fontWeight: 800,
              fontSize: 14, cursor: 'pointer',
            }}
          >
            + ADD EXERCISE
          </button>
        ) : (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                autoFocus
                type="search"
                placeholder="Search exercises…"
                value={exSearch}
                onChange={e => setExSearch(e.target.value)}
                style={{ flex: 1, fontSize: 14 }}
              />
              <button onClick={() => { setShowExSearch(false); setExSearch('') }}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 18 }}>✕</button>
            </div>
            <div style={{ maxHeight: 260, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
              {filteredExNames.map(name => (
                <button
                  key={name}
                  onClick={() => addExercise(name)}
                  style={{
                    background: 'var(--surface-2)', border: 'none', borderRadius: 8,
                    padding: '10px 12px', textAlign: 'left', cursor: 'pointer',
                    fontFamily: 'var(--font-display)', fontSize: 14, fontWeight: 700, color: 'var(--text)',
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ── New workout form for history ──────────────────────────────────────────────
function NewWorkoutForm({ settings = {}, onSave, onCancel }) {
  const [name, setName] = useState('')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [sport, setSport] = useState('gym')
  const [durH, setDurH] = useState(1)
  const [durM, setDurM] = useState(0)
  const [saving, setSaving] = useState(false)

  // Activity-specific fields
  const [distance, setDistance] = useState('')
  const [distUnit, setDistUnit] = useState(settings.distanceUnit || 'km')
  const [steps, setSteps] = useState('')
  const [calories, setCalories] = useState('')
  const [intensity, setIntensity] = useState(7)
  const [opponent, setOpponent] = useState('')
  const [score, setScore] = useState('')
  const [notes, setNotes] = useState('')

  const SPORTS = ['gym', 'running', 'walking', 'volleyball', 'tennis', 'ping-pong', 'other']
  const SPORT_EMOJI = { gym: '🏋️', running: '🏃', walking: '🚶', volleyball: '🏐', tennis: '🎾', 'ping-pong': '🏓', other: '⚡' }

  const isRunWalk = sport === 'running' || sport === 'walking'
  const isRacket = sport === 'volleyball' || sport === 'tennis' || sport === 'ping-pong'

  async function handleSave() {
    setSaving(true)
    try {
      const session = {
        id: Date.now().toString(),
        sport,
        name: name.trim() || sport.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
        date: new Date(date + 'T12:00:00').toISOString(),
        duration: durH * 3600 + durM * 60,
        completed: true,
        exercises: [],
        notes: notes.trim() || null,
        // Running / walking
        distance: distance ? parseFloat(distance) : null,
        distanceUnit: (isRunWalk && distance) ? distUnit : null,
        steps: (sport === 'walking' && steps) ? parseInt(steps, 10) : null,
        caloriesBurned: calories ? parseInt(calories, 10) : null,
        // Racket / team sports
        intensity: isRacket ? intensity : null,
        opponent: (isRacket && opponent.trim()) ? opponent.trim() : null,
        score: (isRacket && score.trim()) ? score.trim() : null,
      }
      await onSave(session)
    } finally {
      setSaving(false)
    }
  }

  const fieldStyle = { display: 'flex', flexDirection: 'column', gap: 4 }
  const labelStyle = { color: 'var(--text-muted)', fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase' }

  return (
    <div className="app-safe-fullscreen">
      <div className="app-safe-fullscreen-header">
        <button onClick={onCancel} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 22, cursor: 'pointer', padding: 4 }}>✕</button>
        <div style={{ flex: 1, fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 800, textTransform: 'uppercase' }}>
          Log Activity
        </div>
        <button onClick={handleSave} disabled={saving} className="btn-primary" style={{ padding: '8px 18px', fontSize: 13 }}>
          {saving ? 'SAVING…' : 'SAVE'}
        </button>
      </div>

      <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 16, overflowY: 'auto' }}>

        {/* Sport picker */}
        <div style={fieldStyle}>
          <div style={labelStyle}>Activity Type</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {SPORTS.map(s => (
              <button key={s} onClick={() => setSport(s)}
                style={{
                  padding: '8px 14px', borderRadius: 20, fontSize: 13, cursor: 'pointer',
                  fontFamily: 'var(--font-display)', fontWeight: 700,
                  background: sport === s ? 'var(--accent)' : 'var(--surface)',
                  color: sport === s ? '#000' : 'var(--text)',
                  border: sport === s ? 'none' : '1px solid var(--border)',
                  transition: 'all 0.12s',
                }}
              >
                {SPORT_EMOJI[s]} {s.replace(/-/g, ' ')}
              </button>
            ))}
          </div>
        </div>

        {/* Name + Date row */}
        <div style={{ display: 'flex', gap: 10 }}>
          <div style={{ ...fieldStyle, flex: 1 }}>
            <div style={labelStyle}>Name (optional)</div>
            <input type="text"
              placeholder={sport.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}
              value={name} onChange={e => setName(e.target.value)} />
          </div>
          <div style={{ ...fieldStyle, flex: 0.8 }}>
            <div style={labelStyle}>Date</div>
            <input type="date" value={date} onChange={e => setDate(e.target.value)} />
          </div>
        </div>

        {/* Duration */}
        <div style={fieldStyle}>
          <div style={labelStyle}>Duration</div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, background: 'var(--surface-2)', borderRadius: 12, padding: '10px 14px', border: '1px solid var(--border)' }}>
              <button className="btn-icon" style={{ width: 32, height: 32, flexShrink: 0 }} onClick={() => setDurH(h => Math.max(0, h - 1))}>−</button>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, flex: 1, textAlign: 'center' }}>{durH}h</span>
              <button className="btn-icon" style={{ width: 32, height: 32, flexShrink: 0 }} onClick={() => setDurH(h => Math.min(23, h + 1))}>+</button>
            </div>
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, background: 'var(--surface-2)', borderRadius: 12, padding: '10px 14px', border: '1px solid var(--border)' }}>
              <button className="btn-icon" style={{ width: 32, height: 32, flexShrink: 0 }} onClick={() => setDurM(m => Math.max(0, m - 1))}>−</button>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, flex: 1, textAlign: 'center' }}>{String(durM).padStart(2, '0')}m</span>
              <button className="btn-icon" style={{ width: 32, height: 32, flexShrink: 0 }} onClick={() => setDurM(m => Math.min(59, m + 1))}>+</button>
            </div>
          </div>
        </div>

        {/* ── Running-specific ── */}
        {sport === 'running' && (
          <>
            <div style={fieldStyle}>
              <div style={labelStyle}>Distance (optional)</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input type="number" placeholder="0.00" min="0" step="0.01"
                  value={distance} onChange={e => setDistance(e.target.value)}
                  style={{ flex: 1 }} />
                <div style={{ display: 'flex', background: 'var(--surface-2)', borderRadius: 10, border: '1px solid var(--border)', overflow: 'hidden' }}>
                  {['km', 'mi'].map(u => (
                    <button key={u} onClick={() => setDistUnit(u)} style={{
                      padding: '0 14px', background: distUnit === u ? 'var(--accent)' : 'transparent',
                      color: distUnit === u ? '#000' : 'var(--text)', border: 'none', cursor: 'pointer',
                      fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13,
                    }}>{u}</button>
                  ))}
                </div>
              </div>
            </div>
            <div style={fieldStyle}>
              <div style={labelStyle}>Calories Burned (optional)</div>
              <input type="number" placeholder="e.g. 450" min="0"
                value={calories} onChange={e => setCalories(e.target.value)} />
            </div>
          </>
        )}

        {/* ── Walking-specific ── */}
        {sport === 'walking' && (
          <>
            <div style={fieldStyle}>
              <div style={labelStyle}>Steps (optional)</div>
              <input type="number" placeholder="e.g. 8000" min="0" step="100"
                value={steps} onChange={e => setSteps(e.target.value)} />
            </div>
            <div style={fieldStyle}>
              <div style={labelStyle}>Distance (optional)</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input type="number" placeholder="0.00" min="0" step="0.01"
                  value={distance} onChange={e => setDistance(e.target.value)}
                  style={{ flex: 1 }} />
                <div style={{ display: 'flex', background: 'var(--surface-2)', borderRadius: 10, border: '1px solid var(--border)', overflow: 'hidden' }}>
                  {['km', 'mi'].map(u => (
                    <button key={u} onClick={() => setDistUnit(u)} style={{
                      padding: '0 14px', background: distUnit === u ? 'var(--accent)' : 'transparent',
                      color: distUnit === u ? '#000' : 'var(--text)', border: 'none', cursor: 'pointer',
                      fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13,
                    }}>{u}</button>
                  ))}
                </div>
              </div>
            </div>
            <div style={fieldStyle}>
              <div style={labelStyle}>Calories Burned (optional)</div>
              <input type="number" placeholder="e.g. 300" min="0"
                value={calories} onChange={e => setCalories(e.target.value)} />
            </div>
          </>
        )}

        {/* ── Volleyball / Tennis / Ping-pong ── */}
        {isRacket && (
          <>
            <div style={fieldStyle}>
              <div style={labelStyle}>Opponent / Team (optional)</div>
              <input type="text" placeholder="Who did you play against?"
                value={opponent} onChange={e => setOpponent(e.target.value)} />
            </div>
            <div style={fieldStyle}>
              <div style={labelStyle}>Score (optional)</div>
              <input type="text" placeholder="e.g. 3–1 or 21–18"
                value={score} onChange={e => setScore(e.target.value)} />
            </div>
            <div style={fieldStyle}>
              <div style={labelStyle}>Intensity — {intensity}/10</div>
              <input type="range" min="1" max="10" value={intensity}
                onChange={e => setIntensity(Number(e.target.value))}
                style={{ width: '100%', accentColor: 'var(--accent)' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: 11 }}>
                <span>Easy</span><span>Max</span>
              </div>
            </div>
          </>
        )}

        {/* ── Gym ── */}
        {sport === 'gym' && (
          <div style={{ color: 'var(--text-secondary)', fontSize: 12, padding: '8px 12px', background: 'var(--surface-2)', borderRadius: 10 }}>
            💡 After saving, open the session to add exercises and sets.
          </div>
        )}

        {/* ── Other ── */}
        {sport === 'other' && (
          <>
            <div style={fieldStyle}>
              <div style={labelStyle}>Intensity — {intensity}/10</div>
              <input type="range" min="1" max="10" value={intensity}
                onChange={e => setIntensity(Number(e.target.value))}
                style={{ width: '100%', accentColor: 'var(--accent)' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: 11 }}>
                <span>Easy</span><span>Max</span>
              </div>
            </div>
            <div style={fieldStyle}>
              <div style={labelStyle}>Notes (optional)</div>
              <textarea placeholder="Any details…" rows={3}
                value={notes} onChange={e => setNotes(e.target.value)}
                style={{ resize: 'none' }} />
            </div>
          </>
        )}

      </div>
    </div>
  )
}

// ── Detail sheet ──────────────────────────────────────────────────────────────
function SessionDetail({ session, settings = {}, onClose, onDelete, onRename, onUpdateDuration, onUpdateDate, onUpdateExercises, onUpdateIcons }) {
  // localSession shadows the prop so UI updates immediately after saves
  // without waiting for the parent's setSelected re-render cycle.
  const [localSession, setLocalSession] = useState(session)
  useEffect(() => { setLocalSession(session) }, [session])

  const sport = localSession.sport || 'gym'
  const isGym = sport === 'gym'
  const isRunWalk = sport === 'running' || sport === 'walking'
  const volume = FitnessDB.calcVolume(localSession)
  const totalSets = (localSession.exercises || []).reduce((a, e) => a + (e.sets || []).length, 0)

  const [editingExercises, setEditingExercises] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [nameVal, setNameVal] = useState(localSession.name || sportLabel(sport))
  const [showIconPicker, setShowIconPicker] = useState(false)
  const sessionIcons = getSessionIcons(localSession)

  // Duration editing
  const [editingDuration, setEditingDuration] = useState(false)
  const [durH, setDurH] = useState(Math.floor((localSession.duration || 0) / 3600))
  const [durM, setDurM] = useState(Math.floor(((localSession.duration || 0) % 3600) / 60))

  // Date editing
  const [editingDate, setEditingDate] = useState(false)
  const [dateVal, setDateVal] = useState(localSession.date ? localSession.date.slice(0, 10) : '')

  async function submitDate() {
    if (dateVal && dateVal !== localSession.date?.slice(0, 10)) {
      // Store as ISO datetime at noon local time to avoid UTC day-shifting
      const iso = new Date(dateVal + 'T12:00:00').toISOString()
      await onUpdateDate(localSession.id, iso)
    }
    setEditingDate(false)
  }

  // Delete confirmation
  const [confirmDelete, setConfirmDelete] = useState(false)

  // Save as template
  const [savingTemplate, setSavingTemplate] = useState(false)
  const [templateSubmitting, setTemplateSubmitting] = useState(false)
  const [templateName, setTemplateName] = useState(localSession.name || sportLabel(sport))
  const [templateSaved, setTemplateSaved] = useState(false)
  const [templateError, setTemplateError] = useState('')

  async function handleSaveTemplate() {
    const name = templateName.trim()
    if (!name) {
      setTemplateError('Enter a template name before saving.')
      return
    }

    setTemplateSubmitting(true)
    setTemplateError('')
    try {
      const exercises = (localSession.exercises || []).map(ex => ({
        name: ex.name,
        muscle: ex.muscle || '',
        equipment: ex.equipment || '',
        defaultMode: ex.weightMode || 'barbell',
        supersetId: ex.supersetId || null,
        label: ex.label || '',
      }))
      await FitnessDB.saveWorkoutTemplates([{
        id: Date.now().toString(),
        name,
        icons: localSession.icons || null,
        exercises,
      }])
      setTemplateSubmitting(false)
      setSavingTemplate(false)
      setTemplateSaved(true)
      setTimeout(() => setTemplateSaved(false), 2500)
    } catch (err) {
      setTemplateSubmitting(false)
      setTemplateError(err?.message || 'Could not save this template right now.')
    }
  }

  async function submitRename() {
    const trimmed = nameVal.trim()
    if (trimmed && trimmed !== (localSession.name || sportLabel(sport))) {
      await onRename(localSession.id, trimmed)
    }
    setEditingName(false)
  }

  async function submitDuration() {
    const secs = durH * 3600 + durM * 60
    if (secs !== localSession.duration) await onUpdateDuration(localSession.id, secs)
    setEditingDuration(false)
  }

  // Use stored calories_burned from DB if available; otherwise compute on-the-fly
  // using the latest body weight from the journal API.
  const [computedBurn, setComputedBurn] = useState(null)
  useEffect(() => {
    if (localSession.caloriesBurned) { setComputedBurn(null); return }  // stored value wins; clear any stale estimate
    if (!localSession.duration) return
    fetchLatestWeightKg().then(wKg => {
      if (!wKg) return
      const burn = FitnessDB.calcSessionBurn(localSession, wKg)
      if (burn) setComputedBurn(burn)
    }).catch(() => {})
  }, [localSession.id, localSession.caloriesBurned, localSession.duration])
  const sessionBurn = localSession.caloriesBurned || computedBurn || null

  let paceStr = null
  if (localSession.distance > 0 && localSession.duration > 0) {
    const minsPerUnit = localSession.duration / 60 / localSession.distance
    const pm = Math.floor(minsPerUnit)
    const ps = Math.round((minsPerUnit - pm) * 60)
    paceStr = `${pm}:${String(ps).padStart(2,'0')} /${localSession.distanceUnit || 'km'}`
  }

  if (editingExercises) {
    return (
      <WorkoutExerciseEditor
        session={localSession}
        settings={settings}
        onSave={async (exercises) => {
          const updated = await onUpdateExercises(localSession.id, exercises)
          if (updated) setLocalSession(updated)
          setEditingExercises(false)
        }}
        onCancel={() => setEditingExercises(false)}
      />
    )
  }

  return (
    <BottomSheet
      onClose={onClose}
      contentStyle={{ maxHeight: '90dvh', display: 'flex', flexDirection: 'column', padding: 0 }}
    >
        <div style={{ overflowY: 'auto', flex: 1, padding: '0 16px' }}>

        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
          <div style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              {sessionIcons.length > 0
                ? <MuscleIconRow icons={sessionIcons} size={30} />
                : <span style={{ fontSize: 24 }}>{SPORT_EMOJI[sport] || '⚡'}</span>
              }
              {editingName ? (
                <input
                  autoFocus
                  value={nameVal}
                  onChange={e => setNameVal(e.target.value)}
                  onBlur={submitRename}
                  onKeyDown={e => { if (e.key === 'Enter') submitRename(); if (e.key === 'Escape') setEditingName(false) }}
                  style={{
                    fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800,
                    textTransform: 'uppercase', background: 'transparent',
                    border: 'none', borderBottom: '2px solid var(--accent)',
                    color: 'var(--text)', outline: 'none', width: '100%', padding: '2px 0',
                  }}
                />
              ) : (
                <button
                  onClick={() => { setNameVal(localSession.name || sportLabel(sport)); setEditingName(true) }}
                  style={{
                    fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800,
                    textTransform: 'uppercase', color: 'var(--text)',
                    background: 'none', border: 'none', cursor: 'pointer', padding: 0,
                    textAlign: 'left',
                  }}
                  title="Tap to rename"
                >
                  {localSession.name || sportLabel(sport)}
                  <span style={{ fontSize: 13, color: 'var(--text-muted)', marginLeft: 6 }}>✏️</span>
                </button>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {editingDate ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="date"
                    value={dateVal}
                    onChange={e => setDateVal(e.target.value)}
                    style={{ fontSize: 13, padding: '4px 8px' }}
                    autoFocus
                  />
                  <button className="btn-primary" style={{ padding: '4px 12px', fontSize: 12 }} onClick={submitDate}>SAVE</button>
                  <button className="btn-secondary" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setEditingDate(false)}>✕</button>
                </div>
              ) : (
                <button
                  onClick={() => { setDateVal(localSession.date?.slice(0, 10) || ''); setEditingDate(true) }}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, textAlign: 'left' }}
                  title="Tap to change date"
                >
                  <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>{fmtDateLong(localSession.date)}</span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 5 }}>✏️</span>
                </button>
              )}
            </div>
          </div>
          <button className="btn-icon" onClick={onClose} aria-label="Close">✕</button>
        </div>

        {/* Key stats row */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 20, padding: '14px 0', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
          {/* Duration — tappable to edit */}
          <button
            onClick={() => { setDurH(Math.floor((localSession.duration||0)/3600)); setDurM(Math.floor(((localSession.duration||0)%3600)/60)); setEditingDuration(true) }}
            style={{ flex: 1, textAlign: 'center', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
            title="Tap to edit duration"
          >
            <div style={{ color: 'var(--text-muted)', fontSize: 10, fontFamily: 'var(--font-display)', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', marginBottom: 2 }}>Duration ✏️</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800, color: 'var(--accent)' }}>
              {fmtDuration(localSession.duration) || '—'}
            </div>
          </button>
          {isGym && volume > 0 && <StatBlock label="Volume" value={`${Math.round(volume / 1000 * 10) / 10}k`} sub="lbs total" />}
          {isGym && totalSets > 0 && <StatBlock label="Sets" value={totalSets} sub={`${(localSession.exercises||[]).length} exercises`} />}
          {isRunWalk && localSession.distance > 0 && <StatBlock label="Distance" value={Number(localSession.distance).toFixed(2)} sub={localSession.distanceUnit || 'km'} />}
          {isRunWalk && paceStr && <StatBlock label="Avg Pace" value={paceStr} />}
          {sessionBurn && <StatBlock label="🔥 Burn" value={sessionBurn} sub={localSession.caloriesBurned ? 'kcal' : 'kcal est.'} />}
        </div>

        {/* Duration editor */}
        {editingDuration && (
          <div style={{
            marginBottom: 20, padding: '14px', background: 'rgba(251,191,36,0.08)',
            border: '1px solid rgba(251,191,36,0.35)', borderRadius: 12,
          }}>
            <div style={{ fontSize: 11, fontFamily: 'var(--font-display)', fontWeight: 800, color: 'var(--accent)', letterSpacing: '0.06em', marginBottom: 12 }}>EDIT DURATION</div>
            <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 12 }}>
              {/* Hours */}
              <div style={{ flex: 1, textAlign: 'center' }}>
                <div className="label-caps" style={{ fontSize: 10, marginBottom: 6 }}>HOURS</div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <button className="btn-icon" style={{ width: 36, height: 36 }} onClick={() => setDurH(h => Math.max(0, h - 1))}>−</button>
                  <span style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, minWidth: 32, textAlign: 'center' }}>{durH}</span>
                  <button className="btn-icon" style={{ width: 36, height: 36, color: 'var(--accent)' }} onClick={() => setDurH(h => Math.min(23, h + 1))}>+</button>
                </div>
              </div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, color: 'var(--text-muted)' }}>:</div>
              {/* Minutes */}
              <div style={{ flex: 1, textAlign: 'center' }}>
                <div className="label-caps" style={{ fontSize: 10, marginBottom: 6 }}>MINUTES</div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <button className="btn-icon" style={{ width: 36, height: 36 }} onClick={() => setDurM(m => Math.max(0, m - 1))}>−</button>
                  <span style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, minWidth: 32, textAlign: 'center' }}>{String(durM).padStart(2,'0')}</span>
                  <button className="btn-icon" style={{ width: 36, height: 36, color: 'var(--accent)' }} onClick={() => setDurM(m => Math.min(59, m + 1))}>+</button>
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn-secondary" style={{ flex: 1, padding: '10px', fontSize: 13 }} onClick={() => setEditingDuration(false)}>CANCEL</button>
              <button className="btn-primary" style={{ flex: 2, padding: '10px', fontSize: 13 }} onClick={submitDuration}>SAVE</button>
            </div>
          </div>
        )}

        {/* GYM: exercises + sets */}
        {isGym && (localSession.exercises || []).length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18, marginBottom: 16 }}>
            {(() => {
              const histDurations = calcExerciseDurations(
                localSession.exercises,
                localSession.endTime || null
              )
              return groupExercises(localSession.exercises).map((item, gi) => {
                if (item.type === 'superset') {
                  return (
                    <div key={item.id} style={{
                      border: '1px solid rgba(251,191,36,0.4)',
                      borderRadius: 12, overflow: 'hidden',
                    }}>
                      <div style={{
                        background: 'rgba(251,191,36,0.08)', padding: '7px 12px',
                        display: 'flex', alignItems: 'center', gap: 6,
                      }}>
                        <span style={{ fontSize: 13 }}>⚡</span>
                        <span style={{ fontFamily: 'var(--font-display)', fontSize: 11, fontWeight: 800, color: 'var(--accent)', letterSpacing: '0.06em' }}>SUPERSET</span>
                        {histDurations[item.exercises[0].id] > 0 && (
                          <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 4 }}>
                            ⏱ {histDurations[item.exercises[0].id]}m
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: '12px' }}>
                        {item.exercises.map((ex, ei) => (
                          <ExerciseSetList key={ex.id || ex.name} ex={ex} label={String.fromCharCode(65 + ei)} />
                        ))}
                      </div>
                    </div>
                  )
                }
                return (
                  <ExerciseSetList
                    key={item.exercise.id || item.exercise.name}
                    ex={item.exercise}
                    duration={histDurations[item.exercise.id]}
                  />
                )
              })
            })()}
          </div>
        )}

        {/* RUNNING / WALKING */}
        {isRunWalk && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
            {localSession.treadmill != null && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', background: 'var(--surface-2)', borderRadius: 10 }}>
                <span style={{ color: 'var(--text-secondary)', fontSize: 14 }}>Mode</span>
                <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 14 }}>
                  {localSession.treadmill ? '🏃 Treadmill' : '🛰️ Outdoor GPS'}
                </span>
              </div>
            )}
            {localSession.steps > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', background: 'var(--surface-2)', borderRadius: 10 }}>
                <span style={{ color: 'var(--text-secondary)', fontSize: 14 }}>Steps</span>
                <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 14 }}>{localSession.steps.toLocaleString()}</span>
              </div>
            )}
            {localSession.caloriesBurned > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', background: 'var(--surface-2)', borderRadius: 10 }}>
                <span style={{ color: 'var(--text-secondary)', fontSize: 14 }}>Calories Burned</span>
                <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 14, color: '#ef4444' }}>🔥 {localSession.caloriesBurned} kcal</span>
              </div>
            )}
          </div>
        )}

        {/* CARDIO: score / opponent / intensity */}
        {!isGym && !isRunWalk && (localSession.score || localSession.opponent || localSession.intensity) && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
            {localSession.opponent && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', background: 'var(--surface-2)', borderRadius: 10 }}>
                <span style={{ color: 'var(--text-secondary)', fontSize: 14 }}>Opponent</span>
                <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 14 }}>{localSession.opponent}</span>
              </div>
            )}
            {localSession.score && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', background: 'var(--surface-2)', borderRadius: 10 }}>
                <span style={{ color: 'var(--text-secondary)', fontSize: 14 }}>Score</span>
                <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 14 }}>{localSession.score}</span>
              </div>
            )}
            {localSession.intensity != null && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', background: 'var(--surface-2)', borderRadius: 10 }}>
                <span style={{ color: 'var(--text-secondary)', fontSize: 14 }}>Intensity</span>
                <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 14 }}>{localSession.intensity} / 10</span>
              </div>
            )}
          </div>
        )}

        {/* Notes */}
        {localSession.notes && (
          <div style={{ padding: '12px 14px', background: 'rgba(251,191,36,0.06)', border: '1px solid rgba(251,191,36,0.2)', borderRadius: 10, marginBottom: 16 }}>
            <div style={{ color: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-display)', fontWeight: 700, letterSpacing: '0.05em', marginBottom: 4 }}>NOTES</div>
            <div style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.5 }}>{localSession.notes}</div>
          </div>
        )}
        </div>{/* end scroll area */}

        {/* Footer — sticky, always visible */}
        <div style={{ padding: '12px 20px calc(36px + env(safe-area-inset-bottom))', borderTop: '1px solid var(--border)', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>

          {/* Edit Exercises (gym only) */}
          {isGym && !confirmDelete && (
            <button
              onClick={() => setEditingExercises(true)}
              style={{
                width: '100%', padding: '12px',
                background: 'rgba(251,191,36,0.08)', color: 'var(--accent)',
                border: '1px solid rgba(251,191,36,0.3)', borderRadius: 12,
                fontFamily: 'var(--font-display)', fontWeight: 800,
                fontSize: 14, cursor: 'pointer', letterSpacing: '0.05em', textTransform: 'uppercase',
              }}
            >
              ✏️ Edit Exercises
            </button>
          )}

          {/* Edit Icons */}
          {!confirmDelete && (
            <button
              onClick={() => setShowIconPicker(true)}
              style={{
                width: '100%', padding: '12px',
                background: 'rgba(34,211,238,0.07)', color: 'var(--text-secondary)',
                border: '1px solid rgba(34,211,238,0.2)', borderRadius: 12,
                fontFamily: 'var(--font-display)', fontWeight: 800,
                fontSize: 14, cursor: 'pointer', letterSpacing: '0.05em', textTransform: 'uppercase',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
              }}
            >
              <MuscleIconRow icons={sessionIcons} size={22} />
              🏷️ Edit Icons
            </button>
          )}

          {/* Save as Template (gym only) */}
          {isGym && (localSession.exercises || []).length > 0 && !confirmDelete && (
            templateSaved ? (
              <div style={{
                padding: '12px', borderRadius: 12, textAlign: 'center',
                background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.3)',
                fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 13,
                color: '#22c55e', letterSpacing: '0.05em',
              }}>
                ✅ SAVED AS TEMPLATE
              </div>
            ) : savingTemplate ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 11, fontFamily: 'var(--font-display)', fontWeight: 800, color: 'var(--accent)', letterSpacing: '0.06em' }}>TEMPLATE NAME</div>
                <input
                  autoFocus
                  value={templateName}
                  onChange={e => { setTemplateName(e.target.value); if (templateError) setTemplateError('') }}
                  onKeyDown={e => { if (e.key === 'Enter') handleSaveTemplate(); if (e.key === 'Escape') setSavingTemplate(false) }}
                  style={{ fontSize: 15 }}
                />
                {templateError && (
                  <div style={{ color: 'var(--danger)', fontSize: 12 }}>
                    {templateError}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn-secondary" style={{ flex: 1 }} onClick={() => { setSavingTemplate(false); setTemplateError('') }} disabled={templateSubmitting}>CANCEL</button>
                  <button className="btn-primary" style={{ flex: 2, opacity: templateSubmitting ? 0.7 : 1 }} onClick={handleSaveTemplate} disabled={templateSubmitting}>
                    {templateSubmitting ? 'SAVING…' : '💾 SAVE'}
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => {
                  setTemplateName(localSession.name || sportLabel(sport))
                  setTemplateError('')
                  setTemplateSubmitting(false)
                  setSavingTemplate(true)
                }}
                style={{
                  width: '100%', padding: '12px', background: 'rgba(34,211,238,0.08)',
                  color: 'var(--accent)', border: '1px solid rgba(34,211,238,0.3)',
                  borderRadius: 12, fontFamily: 'var(--font-display)', fontWeight: 800,
                  fontSize: 14, cursor: 'pointer', letterSpacing: '0.05em', textTransform: 'uppercase',
                }}
              >
                📋 Save as Template
              </button>
            )
          )}

          {/* Delete */}
          {confirmDelete ? (
            <>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 13, fontWeight: 800, color: 'var(--danger)', textAlign: 'center', marginBottom: 2, letterSpacing: '0.04em' }}>
                Delete this workout permanently?
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn-secondary" style={{ flex: 1 }} onClick={() => setConfirmDelete(false)}>CANCEL</button>
                <button
                  onClick={() => onDelete(localSession.id)}
                  style={{
                    flex: 2, padding: '12px', background: 'var(--danger)',
                    color: '#fff', border: 'none', borderRadius: 12,
                    fontFamily: 'var(--font-display)', fontWeight: 800,
                    fontSize: 14, cursor: 'pointer', letterSpacing: '0.05em', textTransform: 'uppercase',
                  }}
                >🗑️ YES, DELETE</button>
              </div>
            </>
          ) : (
            <button
              onClick={() => setConfirmDelete(true)}
              style={{
                width: '100%', padding: '12px', background: 'rgba(239,68,68,0.1)',
                color: 'var(--danger)', border: '1px solid rgba(239,68,68,0.3)',
                borderRadius: 12, fontFamily: 'var(--font-display)', fontWeight: 800,
                fontSize: 14, cursor: 'pointer', letterSpacing: '0.05em', textTransform: 'uppercase',
              }}
            >
              🗑️ Delete Workout
            </button>
          )}
        </div>
      {showIconPicker && (
        <IconPickerSheet
          currentIcons={localSession.icons || []}
          onSave={async (icons) => {
            if (onUpdateIcons) await onUpdateIcons(localSession.id, icons)
          }}
          onClose={() => setShowIconPicker(false)}
        />
      )}
    </BottomSheet>
  )
}

// ── Calorie recalculation helper ──────────────────────────────────────────────
// Re-runs calcSessionBurn for a session using the latest available body weight.
// Returns the session unchanged if weight is unavailable or burn cannot be computed.
async function recalcSessionCalories(session, settings) {
  if (!session.duration || (session.sport || 'gym') !== 'gym') return session
  try {
    const weightKg = await fetchLatestWeightKg()
    if (!weightKg) return session
    const calorieGoal = settings?.calorieGoal || 'maintain'
    const burned = FitnessDB.calcSessionBurn(session, weightKg, calorieGoal)
    if (burned == null) return session
    return { ...session, caloriesBurned: burned }
  } catch {
    return session
  }
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function HistoryTab({ settings = {}, onStartWorkout }) {
  const [sessions, setSessions] = useState([])
  const [selected, setSelected] = useState(null)
  const [daySheet, setDaySheet] = useState(null) // { dateKey, daySessions }
  const [addingWorkout, setAddingWorkout] = useState(false)
  const [showGymOnly, setShowGymOnly] = useState(false)

  useEffect(() => {
    FitnessDB.getSessions().then(all => setSessions(all.filter(s => s.completed)))
  }, [])

  async function reload() {
    const all = await FitnessDB.getSessions()
    setSessions(all.filter(s => s.completed))
  }

  async function handleDelete(id) {
    // Update UI immediately so the user isn't left staring at a stuck sheet
    setSelected(null)
    setDaySheet(null)
    setSessions(prev => prev.filter(s => s.id !== id))
    try {
      await FitnessDB.deleteWorkout(id)
      await reload()
    } catch (err) {
      console.error('deleteWorkout failed:', err)
      await reload() // restore accurate state even on error
    }
  }

  async function handleRename(id, name) {
    await FitnessDB.renameWorkout(id, name)
    setSessions(prev => prev.map(s => s.id === id ? { ...s, name } : s))
    setSelected(prev => prev?.id === id ? { ...prev, name } : prev)
  }

  async function handleUpdateDuration(id, duration) {
    await FitnessDB.updateSessionDuration(id, duration)
    // Recalculate calories with the new duration
    const all = await FitnessDB.getSessions()
    const session = all.find(s => s.id === id)
    if (session) {
      const updatedWithDuration = { ...session, duration }
      const recalculated = await recalcSessionCalories(updatedWithDuration, settings)
      if (recalculated.caloriesBurned !== session.caloriesBurned) {
        await FitnessDB.saveWorkout(recalculated)
        setSessions(prev => prev.map(s => s.id === id ? recalculated : s))
        setSelected(prev => prev?.id === id ? recalculated : prev)
        return
      }
    }
    setSessions(prev => prev.map(s => s.id === id ? { ...s, duration } : s))
    setSelected(prev => prev?.id === id ? { ...prev, duration } : prev)
  }

  async function handleUpdateDate(id, date) {
    await FitnessDB.updateSessionDate(id, date)
    setSessions(prev => prev.map(s => s.id === id ? { ...s, date } : s))
    setSelected(prev => prev?.id === id ? { ...prev, date } : prev)
  }

  async function handleUpdateExercises(id, exercises) {
    // Get the full session to preserve all other fields, then upsert with updated exercises
    const all = await FitnessDB.getSessions()
    const session = all.find(s => s.id === id)
    if (!session) return
    const updatedWithExercises = { ...session, exercises }
    const recalculated = await recalcSessionCalories(updatedWithExercises, settings)
    await FitnessDB.saveWorkout(recalculated)
    setSessions(prev => prev.map(s => s.id === id ? recalculated : s))
    setSelected(prev => prev?.id === id ? recalculated : prev)
    return recalculated
  }

  async function handleUpdateIcons(id, icons) {
    await FitnessDB.updateSessionIcons(id, icons)
    const updated = icons.length > 0 ? icons : null
    setSessions(prev => prev.map(s => s.id === id ? { ...s, icons: updated } : s))
    setSelected(prev => prev?.id === id ? { ...prev, icons: updated } : prev)
  }

  async function handleAddWorkout(session) {
    // Show result immediately — don't wait for the network round-trip
    setSessions(prev => [session, ...prev])
    setAddingWorkout(false)
    setSelected(session)
    try {
      await FitnessDB.saveWorkout(session)
      await reload() // sync with DB to get any server-side fields
    } catch (err) {
      console.error('saveWorkout failed:', err)
      await reload()
    }
  }

  const visibleSessions = useMemo(() => (
    showGymOnly ? sessions.filter(session => (session.sport || 'gym') === 'gym') : sessions
  ), [sessions, showGymOnly])

  if (addingWorkout) {
    return (
      <NewWorkoutForm
        settings={settings}
        onSave={handleAddWorkout}
        onCancel={() => setAddingWorkout(false)}
      />
    )
  }

  return (
    <div style={{ padding: '12px 16px' }}>
      <div className="toggle-pill" style={{ marginBottom: 12, alignSelf: 'flex-start' }}>
        <button
          className={`toggle-pill-btn${!showGymOnly ? ' active' : ''}`}
          onClick={() => setShowGymOnly(false)}
        >
          All
        </button>
        <button
          className={`toggle-pill-btn${showGymOnly ? ' active' : ''}`}
          onClick={() => setShowGymOnly(true)}
        >
          Gym Only
        </button>
      </div>

      <CalendarHeatmap
        sessions={visibleSessions}
        onDayClick={(dateKey, daySessions) => setDaySheet({ dateKey, daySessions })}
      />

      <div className="section-header">
        <span className="section-title">HISTORY</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>{visibleSessions.length} session{visibleSessions.length !== 1 ? 's' : ''}</span>
          <button
            onClick={() => setAddingWorkout(true)}
            style={{
              background: 'none', border: 'none', color: 'var(--accent)',
              fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 13,
              cursor: 'pointer', padding: '4px 8px', letterSpacing: '0.03em',
            }}
          >
            + ADD
          </button>
        </div>
      </div>

      {visibleSessions.length === 0 && (
        <div className="empty-state">
          <p>{showGymOnly ? 'No gym workouts yet.' : "No workouts yet. Let's change that."}</p>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {visibleSessions.map(s => {
          const sport = s.sport || 'gym'
          const isGym = sport === 'gym'
          const isRunWalk = sport === 'running' || sport === 'walking'
          const vol = FitnessDB.calcVolume(s)
          const totalSets = (s.exercises || []).reduce((a, e) => a + (e.sets || []).length, 0)
          const burn = s.caloriesBurned || null

          const sIcons = getSessionIcons(s)
          return (
            <button key={s.id} onClick={() => setSelected(s)}
              style={{
                background: 'var(--surface)', border: '1px solid var(--border)',
                borderRadius: 16, padding: 16, cursor: 'pointer',
                textAlign: 'left', transition: 'transform 0.15s ease', width: '100%',
              }}
              onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.01)'}
              onMouseLeave={e => e.currentTarget.style.transform = ''}
            >
              {/* Top row: name + date */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {sIcons.length > 0
                    ? <MuscleIconRow icons={sIcons} size={24} />
                    : <span style={{ fontSize: 20 }}>{SPORT_EMOJI[sport] || '⚡'}</span>
                  }
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 800, textTransform: 'uppercase', color: 'var(--text)' }}>
                    {s.name || sportLabel(sport)}
                  </div>
                </div>
                <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                  {fmtDate(s.date)}
                </div>
              </div>

              {/* Stat chips */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: isGym && (s.exercises||[]).length > 0 ? 8 : 0 }}>
                {fmtDuration(s.duration) && <Chip label="⏱" value={fmtDuration(s.duration)} />}
                {isGym && vol > 0 && <Chip label="📦" value={`${Math.round(vol).toLocaleString()} lbs`} />}
                {isGym && totalSets > 0 && <Chip label="sets" value={totalSets} />}
                {isRunWalk && s.distance > 0 && <Chip label="📍" value={`${Number(s.distance).toFixed(2)} ${s.distanceUnit || 'km'}`} />}
                {sport === 'walking' && s.steps > 0 && <Chip label="👣" value={`${s.steps.toLocaleString()} steps`} />}
                {isRunWalk && s.treadmill && <Chip label="mode" value="treadmill" />}
                {!isGym && !isRunWalk && s.score && <Chip label="score" value={s.score} />}
                {!isGym && !isRunWalk && s.intensity && <Chip label="intensity" value={`${s.intensity}/10`} />}
                {burn && <Chip label="🔥" value={`${burn} kcal`} />}
              </div>

              {/* Exercise names for gym */}
              {isGym && (s.exercises || []).length > 0 && (
                <div style={{ color: 'var(--text-secondary)', fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {(s.exercises || []).map(e => e.name).join(' · ')}
                </div>
              )}

              {/* Notes preview for non-gym */}
              {!isGym && s.notes && (
                <div style={{ color: 'var(--text-muted)', fontSize: 12, fontStyle: 'italic', marginTop: 2 }}>
                  {s.notes.slice(0, 60)}{s.notes.length > 60 ? '…' : ''}
                </div>
              )}
            </button>
          )
        })}
      </div>

      {daySheet && (
        <DaySheet
          dateKey={daySheet.dateKey}
          daySessions={daySheet.daySessions}
          onClose={() => setDaySheet(null)}
          onSelectSession={s => setSelected(s)}
        />
      )}

      {selected && (
        <SessionDetail
          session={selected}
          settings={settings}
          onClose={() => setSelected(null)}
          onDelete={handleDelete}
          onRename={handleRename}
          onUpdateDuration={handleUpdateDuration}
          onUpdateDate={handleUpdateDate}
          onUpdateExercises={handleUpdateExercises}
          onUpdateIcons={handleUpdateIcons}
        />
      )}
    </div>
  )
}
