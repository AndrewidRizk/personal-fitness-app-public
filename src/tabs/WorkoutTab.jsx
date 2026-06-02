import { useState, useEffect, useRef, useMemo } from 'react'
import { MUSCLE_ICONS_PNG } from '../assets/muscles/index.js'
import BarbellMode from '../components/BarbellMode'
import DirectMode from '../components/DirectMode'
import DumbbellMode from '../components/DumbbellMode'
import MachineMode from '../components/MachineMode'
import BodyweightMode from '../components/BodyweightMode'
import BottomSheet from '../components/BottomSheet'
import ExercisePhoto from '../components/ExercisePhoto'
import { DEFAULT_EXERCISES, MUSCLE_GROUPS } from '../db/exercises'
import FitnessDB from '../db/FitnessDB'
import { saveDraft, loadDraft, clearDraft } from '../utils/draftCache'

// Returns a map of exerciseId → duration in minutes (null if not enough timestamp data)
// Duration = time from first logged set of this exercise to first logged set of the next,
// or to endTimeMs for the last exercise.
// Superset groups are treated as one block (the superset ID is used as the key instead).
function calcExerciseDurations(exercises, endTimeMs) {
  // Build an ordered list of "blocks" — either a single exId or a supersetId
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

  // For each block, find the earliest loggedAt across all sets in its exercises
  function blockStart(block) {
    let earliest = null
    for (const exId of block.exIds) {
      const ex = exercises.find(e => e.id === exId)
      for (const s of ex?.sets || []) {
        if (s.loggedAt && (earliest === null || s.loggedAt < earliest)) {
          earliest = s.loggedAt
        }
      }
    }
    return earliest
  }

  const starts = blocks.map(b => ({ key: b.key, exIds: b.exIds, start: blockStart(b) }))
  const durations = {}

  for (let i = 0; i < starts.length; i++) {
    const cur = starts[i]
    if (cur.start === null) {
      // No sets logged — no duration
      for (const id of cur.exIds) durations[id] = null
      continue
    }
    // End = start of next block that has sets, or endTimeMs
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

// Accent colors per muscle (for picker highlight, badge border)
const MUSCLE_COLORS = {
  Chest:      '#f87171',
  Back:       '#60a5fa',
  Shoulders:  '#c084fc',
  Biceps:     '#4ade80',
  Triceps:    '#fbbf24',
  Quads:      '#fb923c',
  Hamstrings: '#2dd4bf',
  Glutes:     '#f472b6',
  Calves:     '#818cf8',
  Core:       '#fcd34d',
  Cardio:     '#fbbf24',
  All:        '#fbbf24',
}

// Sport → emoji icon (used for auto-derived icons on sport sessions)
const SPORT_MUSCLE_ICON = {
  running: '🏃', walking: '🚶', volleyball: '🏐',
  tennis: '🎾', 'ping-pong': '🏓', other: '🏅',
}

// Auto-derive up to 3 muscle group icons from a session's exercises (most common first)
export function getSessionIcons(session) {
  if (!session) return []
  if (session.icons && session.icons.length > 0) return session.icons
  const sport = session.sport || 'gym'
  if (sport !== 'gym') {
    const icon = SPORT_MUSCLE_ICON[sport]
    return icon ? [icon] : []
  }
  const counts = {}
  for (const ex of session.exercises || []) {
    if (ex.muscle) counts[ex.muscle] = (counts[ex.muscle] || 0) + 1
  }
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([m]) => m)
}

// Auto-derive icons from a template's exercise list
export function getTemplateIcons(template) {
  if (!template) return []
  if (template.icons && template.icons.length > 0) return template.icons
  const counts = {}
  for (const ex of template.exercises || []) {
    const name = typeof ex === 'string' ? ex : ex.name
    const def = DEFAULT_EXERCISES.find(e => e.name === name)
    if (def?.muscle) counts[def.muscle] = (counts[def.muscle] || 0) + 1
  }
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([m]) => m)
}

// Renders a row of muscle PNG icons or sport emoji
export function MuscleIconRow({ icons, size = 32, style = {} }) {
  if (!icons || icons.length === 0) return null
  return (
    <div style={{ display: 'flex', gap: 4, alignItems: 'center', ...style }}>
      {icons.map(m => {
        const url = MUSCLE_ICONS_PNG[m]
        if (url) {
          return (
            <img key={m} src={url} alt={m} title={m}
              style={{ width: size, height: size, objectFit: 'contain', flexShrink: 0 }} />
          )
        }
        // Sport emoji fallback
        const color = MUSCLE_COLORS[m] || '#fbbf24'
        return (
          <span key={m} title={m} style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: size, height: size, borderRadius: 8, flexShrink: 0,
            fontSize: size * 0.75, lineHeight: 1,
            background: `${color}18`, border: `1px solid ${color}44`,
          }}>{m}</span>
        )
      })}
    </div>
  )
}

// Bottom sheet for picking multiple muscle group tags
export function IconPickerSheet({ currentIcons = [], onSave, onClose }) {
  const PICKABLE = MUSCLE_GROUPS.filter(m => m !== 'All')
  const [selected, setSelected] = useState(new Set(currentIcons))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  function toggle(m) {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(m)) next.delete(m)
      else next.add(m)
      return next
    })
  }

  async function handleSave() {
    setSaving(true)
    setError('')
    try {
      await onSave([...selected])
      onClose()
    } catch (err) {
      setError(err?.message || 'Could not save icons right now.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <BottomSheet onClose={onClose}>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800, textTransform: 'uppercase', marginBottom: 4 }}>
          Tag Muscle Groups
        </div>
        <div style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 16 }}>
          Select all muscle groups this workout targets
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 24 }}>
          {PICKABLE.map(m => {
            const active = selected.has(m)
            const url = MUSCLE_ICONS_PNG[m]
            const color = MUSCLE_COLORS[m] || '#fbbf24'
            if (!url) return null
            return (
              <button
                key={m}
                onClick={() => toggle(m)}
                style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
                  padding: '10px 6px', borderRadius: 14, cursor: 'pointer',
                  background: active ? `${color}18` : 'var(--surface-2)',
                  border: `2px solid ${active ? color : 'var(--border)'}`,
                  transition: 'all 0.15s',
                  transform: active ? 'scale(1.04)' : 'scale(1)',
                }}
                aria-pressed={active}
                aria-label={m}
              >
                <img src={url} alt={m}
                  style={{ width: 44, height: 44, objectFit: 'contain',
                    filter: active ? 'none' : 'grayscale(40%) opacity(0.6)' }} />
                <span style={{
                  fontFamily: 'var(--font-display)', fontSize: 9, fontWeight: 800,
                  color: active ? color : 'var(--text-muted)',
                  textTransform: 'uppercase', letterSpacing: '0.05em',
                }}>{m}</span>
              </button>
            )
          })}
        </div>

        {error && (
          <div style={{ color: 'var(--danger)', fontSize: 12, marginBottom: 12 }}>
            {error}
          </div>
        )}

        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn-secondary" style={{ flex: 1 }} onClick={onClose} disabled={saving}>CANCEL</button>
          <button className="btn-primary" style={{ flex: 2, opacity: saving ? 0.7 : 1 }}
            onClick={handleSave} disabled={saving}>
            {saving ? 'SAVING…' : `SAVE (${selected.size} selected)`}
          </button>
        </div>
    </BottomSheet>
  )
}

const SPORTS = [
  { id: 'gym', label: 'Gym' },
  { id: 'running', label: 'Running' },
  { id: 'walking', label: 'Walking' },
  { id: 'volleyball', label: 'Volleyball' },
  { id: 'tennis', label: 'Tennis' },
  { id: 'ping-pong', label: 'Ping Pong' },
  { id: 'other', label: 'Other' },
]

function useElapsed(startTime) {
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    if (!startTime) return
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - startTime) / 1000)), 1000)
    return () => clearInterval(id)
  }, [startTime])
  return elapsed
}

function fmtTime(secs) {
  const h = Math.floor(secs / 3600)
  const m = Math.floor((secs % 3600) / 60)
  const s = secs % 60
  if (h > 0) return `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`
  return `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`
}

// ── No active workout ─────────────────────────────────────────────────────────
function StartScreen({ onStart, onStartTemplate }) {
  const [sport, setSport] = useState('gym')
  const [templates, setTemplates] = useState([])
  const [editingTemplate, setEditingTemplate] = useState(null)
  const [deletingTemplate, setDeletingTemplate] = useState(null)

  async function loadTemplates() {
    const next = await FitnessDB.getWorkoutTemplates()
    setTemplates(next)
  }

  useEffect(() => {
    loadTemplates().catch(() => {})
  }, [])

  return (
    <div style={{ padding: '24px 16px', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div>
        <div className="section-title" style={{ marginBottom: 12, fontSize: 24 }}>NEW WORKOUT</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {SPORTS.map(s => (
            <button key={s.id}
              className={`btn-secondary${sport === s.id ? ' active' : ''}`}
              style={sport === s.id ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : {}}
              onClick={() => setSport(s.id)}
            >{s.label}</button>
          ))}
        </div>
      </div>
      <button className="btn-primary" onClick={() => onStart(sport)}>
        <span>⚡</span> START {SPORTS.find(s => s.id === sport)?.label.toUpperCase()}
      </button>

      {/* Templates section */}
      <div>
        <div className="section-header" style={{ marginBottom: 10 }}>
          <span className="section-title">TEMPLATES</span>
        </div>
        {templates.length === 0 ? (
          <div className="empty-state">
            <p>No templates yet. Save a workout as a template to see it here.</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 10 }}>
            {templates.map(t => {
              const tIcons = getTemplateIcons(t)
              return (
                <div
                  key={t.id}
                  style={{
                    background: 'var(--surface)', border: '1px solid var(--border)',
                    borderRadius: 12, padding: '14px', position: 'relative',
                    transition: 'transform 0.15s ease',
                  }}
                  onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.02)'}
                  onMouseLeave={e => e.currentTarget.style.transform = ''}
                >
                  <div style={{ position: 'absolute', top: 8, right: 8, display: 'flex', gap: 6, zIndex: 1 }}>
                    <button
                      onClick={e => { e.stopPropagation(); setEditingTemplate(t) }}
                      style={{
                        width: 28, height: 28, borderRadius: 999, border: '1px solid rgba(34,211,238,0.25)',
                        background: 'rgba(34,211,238,0.08)', color: 'var(--text-secondary)',
                        cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 13,
                      }}
                      aria-label={`Edit icons for ${t.name}`}
                      title="Edit icons"
                    >
                      🏷️
                    </button>
                    <button
                      onClick={e => { e.stopPropagation(); setDeletingTemplate(t) }}
                      style={{
                        width: 28, height: 28, borderRadius: 999, border: '1px solid rgba(239,68,68,0.25)',
                        background: 'rgba(239,68,68,0.08)', color: 'var(--danger)',
                        cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 16, fontWeight: 700,
                      }}
                      aria-label={`Delete ${t.name}`}
                      title="Delete template"
                    >
                      ×
                    </button>
                  </div>
                  <button
                    onClick={() => onStartTemplate(t)}
                    style={{
                      background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left',
                      width: '100%', color: 'inherit',
                    }}
                  >
                    {tIcons.length > 0 && (
                      <MuscleIconRow icons={tIcons} size={28} style={{ marginBottom: 8 }} />
                    )}
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 800, color: 'var(--text)', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: 4, paddingRight: 44 }}>
                      {t.name}
                    </div>
                    <div style={{ color: 'var(--text-secondary)', fontSize: 12, marginBottom: 6 }}>
                      {t.exercises.length} exercise{t.exercises.length !== 1 ? 's' : ''}
                    </div>
                    <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>
                      {t.exercises.slice(0, 3).map(e => typeof e === 'string' ? e : e.name).join(', ')}{t.exercises.length > 3 ? '…' : ''}
                    </div>
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>
      {editingTemplate && (
        <IconPickerSheet
          currentIcons={editingTemplate.icons && editingTemplate.icons.length > 0 ? editingTemplate.icons : getTemplateIcons(editingTemplate)}
          onSave={async (icons) => {
            await FitnessDB.updateTemplateIcons(editingTemplate.id, icons)
            await loadTemplates()
            setEditingTemplate(null)
          }}
          onClose={() => setEditingTemplate(null)}
        />
      )}
      {deletingTemplate && (
        <BottomSheet onClose={() => setDeletingTemplate(null)}>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800, textTransform: 'uppercase', marginBottom: 10 }}>
            Delete Template
          </div>
          <div style={{ color: 'var(--text-secondary)', fontSize: 14, marginBottom: 18 }}>
            Delete "{deletingTemplate.name}" permanently?
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn-secondary" style={{ flex: 1 }} onClick={() => setDeletingTemplate(null)}>CANCEL</button>
            <button
              className="btn-primary"
              style={{ flex: 2, background: 'var(--danger)', color: '#fff' }}
              onClick={async () => {
                await FitnessDB.deleteWorkoutTemplate(deletingTemplate.id)
                await loadTemplates()
                setDeletingTemplate(null)
              }}
            >
              DELETE
            </button>
          </div>
        </BottomSheet>
      )}
    </div>
  )
}

// ── Custom exercise persistence ───────────────────────────────────────────────
const CUSTOM_EX_KEY = 'custom_exercises'

function loadCustomExercises() {
  try { return JSON.parse(localStorage.getItem(CUSTOM_EX_KEY) || '[]') } catch { return [] }
}
function saveCustomExercises(list) {
  localStorage.setItem(CUSTOM_EX_KEY, JSON.stringify(list))
}

// ── Create-custom-exercise form ───────────────────────────────────────────────
function CustomExerciseForm({ onSave, onCancel, existingNames }) {
  const [name, setName]         = useState('')
  const [muscle, setMuscle]     = useState('Chest')
  const [equipment, setEquip]   = useState('bodyweight')
  const [mode, setMode]         = useState('direct')

  const equipOptions = ['barbell','dumbbell','cable','machine','bodyweight','other']
  const modeOptions  = [
    { value: 'barbell',    label: 'Barbell' },
    { value: 'direct',     label: 'Direct' },
    { value: 'machine',    label: 'Machine' },
    { value: 'bodyweight', label: 'Bodyweight' },
  ]

  const nameExists = existingNames.has(name.trim().toLowerCase())
  const canSave    = name.trim().length > 0 && !nameExists

  function handleSave() {
    if (!canSave) return
    onSave({
      name: name.trim(),
      muscle,
      equipment,
      defaultMode: mode,
      gifUrl: null,
      custom: true,
    })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Name */}
      <div>
        <div className="label-caps" style={{ marginBottom: 6 }}>EXERCISE NAME</div>
        <input
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="e.g. Banded Pull-Apart"
          autoFocus
          style={{ width: '100%', boxSizing: 'border-box' }}
          onKeyDown={e => e.key === 'Enter' && handleSave()}
        />
        {nameExists && (
          <div style={{ color: 'var(--danger)', fontSize: 12, marginTop: 4 }}>
            An exercise with this name already exists
          </div>
        )}
      </div>

      {/* Muscle group */}
      <div>
        <div className="label-caps" style={{ marginBottom: 6 }}>MUSCLE GROUP</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {MUSCLE_GROUPS.filter(m => m !== 'All' && m !== 'Cardio').map(m => (
            <button key={m}
              onClick={() => setMuscle(m)}
              style={{
                background: muscle === m ? 'var(--accent)' : 'var(--surface-2)',
                color: muscle === m ? '#000' : 'var(--text-secondary)',
                border: '1px solid ' + (muscle === m ? 'var(--accent)' : 'var(--border)'),
                borderRadius: 20, padding: '5px 12px', fontSize: 12,
                fontFamily: 'var(--font-display)', fontWeight: 700,
                textTransform: 'uppercase', cursor: 'pointer',
              }}
            >{m}</button>
          ))}
        </div>
      </div>

      {/* Equipment */}
      <div>
        <div className="label-caps" style={{ marginBottom: 6 }}>EQUIPMENT</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {equipOptions.map(eq => (
            <button key={eq}
              onClick={() => setEquip(eq)}
              style={{
                background: equipment === eq ? 'var(--accent)' : 'var(--surface-2)',
                color: equipment === eq ? '#000' : 'var(--text-secondary)',
                border: '1px solid ' + (equipment === eq ? 'var(--accent)' : 'var(--border)'),
                borderRadius: 20, padding: '5px 12px', fontSize: 12,
                fontFamily: 'var(--font-display)', fontWeight: 700,
                textTransform: 'uppercase', cursor: 'pointer',
              }}
            >{eq}</button>
          ))}
        </div>
      </div>

      {/* Default weight mode */}
      <div>
        <div className="label-caps" style={{ marginBottom: 6 }}>DEFAULT WEIGHT INPUT</div>
        <div className="toggle-pill">
          {modeOptions.map(o => (
            <button key={o.value}
              className={`toggle-pill-btn${mode === o.value ? ' active' : ''}`}
              onClick={() => setMode(o.value)}
            >{o.label}</button>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
        <button className="btn-secondary" style={{ flex: 1 }} onClick={onCancel}>CANCEL</button>
        <button className="btn-primary" style={{ flex: 2 }} onClick={handleSave} disabled={!canSave}>
          ADD EXERCISE
        </button>
      </div>
    </div>
  )
}

// ── Exercise search/add sheet with muscle filter ──────────────────────────────
function ExerciseSearchSheet({ onAdd, onClose }) {
  const [query, setQuery]       = useState('')
  const [muscle, setMuscle]     = useState('All')
  const [expanded, setExpanded] = useState(null)
  const [showCreate, setShowCreate] = useState(false)
  const [customExercises, setCustomExercises] = useState(() => loadCustomExercises())

  const allExercises = [...DEFAULT_EXERCISES, ...customExercises]

  const existingNames = new Set(allExercises.map(e => e.name.toLowerCase()))

  const filtered = allExercises.filter(e => {
    const matchMuscle = muscle === 'All' || e.muscle === muscle
    const matchQuery = !query ||
      e.name.toLowerCase().includes(query.toLowerCase()) ||
      e.muscle.toLowerCase().includes(query.toLowerCase()) ||
      e.equipment.toLowerCase().includes(query.toLowerCase())
    return matchMuscle && matchQuery
  })

  function handleCreateSave(ex) {
    const updated = [...customExercises, ex]
    saveCustomExercises(updated)
    setCustomExercises(updated)
    setShowCreate(false)
    onAdd(ex)
    onClose()
  }

  function handleDeleteCustom(name, e) {
    e.stopPropagation()
    const updated = customExercises.filter(ex => ex.name !== name)
    saveCustomExercises(updated)
    setCustomExercises(updated)
  }

  return (
    <BottomSheet onClose={onClose}>

        {showCreate ? (
          <>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800, textTransform: 'uppercase', marginBottom: 16 }}>
              ✏️ Create Exercise
            </div>
            <CustomExerciseForm
              onSave={handleCreateSave}
              onCancel={() => setShowCreate(false)}
              existingNames={existingNames}
            />
          </>
        ) : (
          <>
            {/* Header row */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, textTransform: 'uppercase' }}>
                Add Exercise
              </div>
              <button
                onClick={() => setShowCreate(true)}
                style={{
                  background: 'var(--accent)', color: '#000', border: 'none',
                  borderRadius: 10, padding: '7px 14px', fontSize: 12,
                  fontFamily: 'var(--font-display)', fontWeight: 800,
                  cursor: 'pointer', textTransform: 'uppercase', letterSpacing: '0.04em',
                }}
              >
                ✏️ CUSTOM
              </button>
            </div>

            {/* Search */}
            <input
              type="search"
              placeholder="Search by name, muscle, equipment…"
              value={query}
              onChange={e => setQuery(e.target.value)}
              autoFocus
              style={{ marginBottom: 10 }}
            />

            {/* Muscle group filter chips */}
            <div className="scroll-x" style={{ display: 'flex', gap: 6, paddingBottom: 12, marginBottom: 4 }}>
              {MUSCLE_GROUPS.map(m => (
                <button key={m}
                  onClick={() => setMuscle(m)}
                  style={{
                    flexShrink: 0,
                    background: muscle === m ? 'var(--accent)' : 'var(--surface-2)',
                    color: muscle === m ? '#000' : 'var(--text-secondary)',
                    border: '1px solid ' + (muscle === m ? 'var(--accent)' : 'var(--border)'),
                    borderRadius: 20, padding: '6px 14px', fontSize: 12,
                    fontFamily: 'var(--font-display)', fontWeight: 700,
                    textTransform: 'uppercase', cursor: 'pointer',
                    transition: 'all 0.15s ease', letterSpacing: '0.04em',
                  }}
                >{m}</button>
              ))}
            </div>

            <div style={{ color: 'var(--text-muted)', fontSize: 12, marginBottom: 8 }}>
              {filtered.length} exercise{filtered.length !== 1 ? 's' : ''}
              {customExercises.length > 0 && ` · ${customExercises.length} custom`}
            </div>

            {/* Exercise list */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {filtered.map(ex => (
                <div key={ex.name}>
                  <div
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      padding: '10px 4px', borderBottom: '1px solid var(--border)',
                      cursor: 'pointer',
                    }}
                    onClick={() => setExpanded(expanded === ex.name ? null : ex.name)}
                  >
                    <div style={{
                      width: 44, height: 44, borderRadius: 10, flexShrink: 0,
                      background: ex.custom ? 'rgba(251,191,36,0.15)' : (MUSCLE_COLORS[ex.muscle] || 'var(--surface-2)'),
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 20, border: ex.custom ? '1px solid rgba(251,191,36,0.4)' : 'none',
                    }}>
                      {ex.custom ? '✏️' : (MUSCLE_ICONS_PNG[ex.muscle]
                        ? <img src={MUSCLE_ICONS_PNG[ex.muscle]} alt={ex.muscle} style={{ width: 28, height: 28, objectFit: 'contain' }} />
                        : '🏋️')}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 700, textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {ex.name}
                        </div>
                        {ex.custom && (
                          <span style={{ fontSize: 10, color: 'var(--accent)', fontFamily: 'var(--font-display)', fontWeight: 800, letterSpacing: '0.05em', flexShrink: 0 }}>CUSTOM</span>
                        )}
                      </div>
                      <div style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                        {ex.muscle} · {ex.equipment}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                      {!ex.custom && (
                        <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                          {expanded === ex.name ? '▲' : '📷'}
                        </span>
                      )}
                      {ex.custom && (
                        <button
                          onClick={e2 => handleDeleteCustom(ex.name, e2)}
                          style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', fontSize: 16, padding: '4px 6px' }}
                          aria-label={`Delete ${ex.name}`}
                        >🗑️</button>
                      )}
                      <button
                        onClick={e2 => { e2.stopPropagation(); onAdd(ex); onClose() }}
                        style={{
                          background: 'var(--accent)', color: '#000', border: 'none',
                          borderRadius: 8, width: 32, height: 32, fontSize: 20,
                          fontWeight: 800, cursor: 'pointer',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                        }}
                        aria-label={`Add ${ex.name}`}
                      >+</button>
                    </div>
                  </div>

                  {expanded === ex.name && !ex.custom && (
                    <div style={{ padding: '8px 0 12px 54px' }}>
                      <ExercisePhoto exercise={ex} size="full" />
                    </div>
                  )}
                </div>
              ))}
              {filtered.length === 0 && (
                <div style={{ color: 'var(--text-muted)', padding: '24px 0', textAlign: 'center' }}>
                  No exercises found —{' '}
                  <button onClick={() => setShowCreate(true)}
                    style={{ background: 'none', border: 'none', color: 'var(--accent)', cursor: 'pointer', fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 14 }}>
                    create "{query}"
                  </button>
                </div>
              )}
            </div>
          </>
        )}
    </BottomSheet>
  )
}

// ── Single exercise logger (used standalone and inside superset) ──────────────
function ExerciseLogger({
  ex, settings, onAddSet, onRemoveSet, onAddDrop, onRemoveDrop, onRemoveExercise, onModeChange,
  onLabelChange,
  onAddToSuperset, onUnlinkSuperset,
  compact = false,   // true when rendered inside a superset card
  labelPrefix = '',  // e.g. "A" or "B"
  exDuration = null, // minutes spent on this exercise (computed from timestamps)
  workoutId = null,  // used to scope draft cache
}) {
  // Load draft once synchronously at component init — useRef so it's read exactly once
  const initDraftRef = useRef(null)
  if (initDraftRef.current === null) {
    initDraftRef.current = (workoutId ? loadDraft(workoutId, ex.id) : null) ?? {}
  }
  const initDraft = initDraftRef.current

  const [weight, setWeight] = useState(initDraft.weight ?? 0)
  const [reps, setReps] = useState(initDraft.reps ?? 8)
  const [seconds, setSeconds] = useState(initDraft.seconds ?? 30)
  const [useSeconds, setUseSeconds] = useState(initDraft.useSeconds ?? false)
  const [showPhoto, setShowPhoto] = useState(!compact)
  const [showLastSets, setShowLastSets] = useState(false)
  const [pr, setPr] = useState(null)
  const [lastSetsData, setLastSetsData] = useState(null) // { date, sets[] }
  // dropState: { setId } when a drop input is open, null otherwise
  const [dropState, setDropState] = useState(null)
  const [dropWeight, setDropWeight] = useState(initDraft.dropWeight ?? 0)
  const [dropReps, setDropReps] = useState(initDraft.dropReps ?? 4)
  const [lastLogTime, setLastLogTime] = useState(null) // timestamp when last set logged
  const [sinceLog, setSinceLog] = useState(0) // seconds since last log
  // For barbell mode: a target weight that triggers plate recalculation in BarbellMode.
  // Start at 0 so that the restore effect below always produces a change BarbellMode can detect
  // (only used when the user entered a numeric target — manual plate adds use leftPlates/rightPlates directly).
  const [barbellTarget, setBarbellTarget] = useState(0)
  // Plate arrays for barbell mode — restored directly from draft (handles manual plate additions)
  const [leftPlates, setLeftPlates] = useState(initDraft.leftPlates ?? [])
  const [rightPlates, setRightPlates] = useState(initDraft.rightPlates ?? [])
  // Past labels used for this exercise (for autocomplete datalist)
  const [labelSuggestions, setLabelSuggestions] = useState([])

  // Restore barbell target from draft — only needed when draft was saved via numeric target input
  // (manual plate adds are already restored via initialLeftPlates/initialRightPlates props)
  useEffect(() => {
    if (initDraft.barbellTarget > 0 && (initDraft.leftPlates ?? []).length === 0) {
      setBarbellTarget(initDraft.barbellTarget)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Persist draft on every relevant input change; refs avoid stale closure on workoutId/ex.id
  const workoutIdRef = useRef(workoutId)
  const exIdRef = useRef(ex.id)
  useEffect(() => {
    if (workoutIdRef.current) {
      saveDraft(workoutIdRef.current, exIdRef.current, { weight, reps, seconds, useSeconds, dropWeight, dropReps, barbellTarget, leftPlates, rightPlates })
    }
  }, [weight, reps, seconds, useSeconds, dropWeight, dropReps, barbellTarget, leftPlates, rightPlates]) // eslint-disable-line react-hooks/exhaustive-deps

  // Tick every 5s to update time-since-last-set display
  useEffect(() => {
    if (!lastLogTime) return
    const id = setInterval(() => setSinceLog(Math.floor((Date.now() - lastLogTime) / 1000)), 5000)
    return () => clearInterval(id)
  }, [lastLogTime])

  useEffect(() => {
    FitnessDB.getPRs().then(prs => {
      const exerciseKey = FitnessDB.getExerciseKey(ex)
      setPr(prs[exerciseKey] || prs[ex.name] || null)
    })
    FitnessDB.getLastExerciseSets(ex.name, ex.label || '').then(setLastSetsData)
    // Collect all unique non-empty labels ever used for this exercise name
    FitnessDB.getSessions().then(sessions => {
      const labels = new Set()
      for (const s of sessions) {
        for (const e of (s.exercises || [])) {
          if (e.name === ex.name && e.label) labels.add(e.label)
        }
      }
      setLabelSuggestions([...labels])
    })
  }, [ex.name, ex.label])

  // Progressive overload suggestion: only for weighted (non-bodyweight) exercises
  // Show when PR exists and PR was logged at > 7 reps
  const overloadTip = (() => {
    if (!pr || ex.weightMode === 'bodyweight') return null
    if (pr.reps > 7) {
      const bump = settings.unit === 'kg' ? 2.5 : 5
      return {
        label: 'UP THE WEIGHT',
        detail: `Try ${pr.weight + bump} ${settings.unit} × ${pr.reps}`,
        sub: `PR was ${pr.weight} × ${pr.reps} — you're ready for more`,
      }
    }
    return null
  })()

  const exerciseDef = DEFAULT_EXERCISES.find(e => e.name === ex.name) || ex
  const modes = ['barbell', 'dumbbell', 'direct', 'machine', 'bodyweight']
  const modeLabels = ['Barbell', 'DB', 'Direct', 'Machine', 'BW']

  const isBodyweight = ex.weightMode === 'bodyweight'

  function logSet() {
    const setData = {
      weight,
      unit: settings.unit,
      isBodyweight,
    }
    if (useSeconds) {
      setData.seconds = seconds
      setData.reps = 0
    } else {
      setData.reps = reps
    }
    onAddSet(ex.id, setData)
    if (workoutId) clearDraft(workoutId, ex.id)
    const now = Date.now()
    setLastLogTime(now)
    setSinceLog(0)
  }

  return (
    <div style={compact ? {} : { marginBottom: 0 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {labelPrefix && (
              <span style={{
                fontFamily: 'var(--font-display)', fontSize: 12, fontWeight: 800,
                background: 'var(--accent)', color: '#000',
                borderRadius: 6, padding: '2px 7px', letterSpacing: '0.05em',
              }}>{labelPrefix}</span>
            )}
            <div style={{ fontFamily: 'var(--font-display)', fontSize: compact ? 16 : 19, fontWeight: 800, textTransform: 'uppercase' }}>
              {ex.name}
            </div>
          </div>
          <div style={{ color: 'var(--text-secondary)', fontSize: 12, marginTop: 2 }}>{ex.muscle}</div>
          {/* Label / variation note */}
          {onLabelChange && (
            <>
              <input
                type="text"
                list={`label-suggestions-${ex.id}`}
                value={ex.label || ''}
                onChange={e => onLabelChange(ex.id, e.target.value)}
                placeholder="label / variation (optional)"
                style={{
                  marginTop: 5,
                  fontSize: 12,
                  padding: '3px 8px',
                  borderRadius: 8,
                  border: '1px solid var(--border)',
                  background: ex.label ? 'rgba(34,211,238,0.07)' : 'transparent',
                  color: ex.label ? '#22d3ee' : 'var(--text-muted)',
                  width: '100%',
                  boxSizing: 'border-box',
                  fontFamily: 'var(--font-mono, monospace)',
                }}
              />
              {labelSuggestions.length > 0 && (
                <datalist id={`label-suggestions-${ex.id}`}>
                  {labelSuggestions.map(l => <option key={l} value={l} />)}
                </datalist>
              )}
              {/* Preset label chips */}
              {exerciseDef.presetLabels && exerciseDef.presetLabels.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 5 }}>
                  {exerciseDef.presetLabels.map(pl => (
                    <button
                      key={pl}
                      onClick={() => onLabelChange(ex.id, ex.label === pl ? '' : pl)}
                      style={{
                        background: ex.label === pl ? 'rgba(34,211,238,0.18)' : 'var(--surface-2)',
                        color: ex.label === pl ? '#22d3ee' : 'var(--text-muted)',
                        border: `1px solid ${ex.label === pl ? 'rgba(34,211,238,0.4)' : 'var(--border)'}`,
                        borderRadius: 20, padding: '3px 10px', fontSize: 11,
                        fontFamily: 'var(--font-display)', fontWeight: 700,
                        textTransform: 'uppercase', letterSpacing: '0.04em',
                        cursor: 'pointer',
                      }}
                    >{pl}</button>
                  ))}
                </div>
              )}
            </>
          )}
          {/* In compact (superset) mode, show label as read-only badge if set */}
          {!onLabelChange && ex.label && (
            <span style={{
              marginTop: 4, display: 'inline-block',
              fontSize: 11, padding: '2px 7px', borderRadius: 8,
              background: 'rgba(34,211,238,0.1)', color: '#22d3ee',
              border: '1px solid rgba(34,211,238,0.25)',
            }}>{ex.label}</span>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
            {pr && (
              <span className="badge-amber" style={{ fontSize: 11 }}>
                🏆 {pr.weight} × {pr.reps}
              </span>
            )}
            {lastSetsData && (
              <button
                onClick={() => setShowLastSets(s => !s)}
                style={{
                  background: showLastSets ? 'rgba(34,211,238,0.15)' : 'var(--surface-2)',
                  border: `1px solid ${showLastSets ? 'rgba(34,211,238,0.4)' : 'var(--border)'}`,
                  borderRadius: 20, padding: '2px 9px', fontSize: 11,
                  color: showLastSets ? '#22d3ee' : 'var(--text-secondary)',
                  cursor: 'pointer', fontFamily: 'var(--font-display)', fontWeight: 700,
                  letterSpacing: '0.03em',
                }}
              >
                {showLastSets ? '▲ last' : '▼ last'}
              </button>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
          <button className="btn-icon" style={{ minWidth: 32, minHeight: 32, fontSize: 13, color: 'var(--text-secondary)' }}
            onClick={() => setShowPhoto(s => !s)} aria-label="Toggle photo">
            {showPhoto ? '▲' : '📷'}
          </button>
          {onUnlinkSuperset && (
            <button className="btn-icon" style={{ minWidth: 32, minHeight: 32, fontSize: 11, color: 'var(--text-muted)' }}
              onClick={() => onUnlinkSuperset(ex.id)} aria-label="Remove from superset" title="Remove from superset">
              ⛓️
            </button>
          )}
          <button className="btn-icon" style={{ minWidth: 32, minHeight: 32, color: 'var(--danger)' }}
            onClick={() => onRemoveExercise(ex.id)} aria-label="Remove exercise">✕</button>
        </div>
      </div>

      {/* Photo */}
      {showPhoto && (
        <div style={{ marginBottom: 12 }}>
          <ExercisePhoto exercise={exerciseDef} size="full" />
        </div>
      )}

      {/* Last session sets — supports multiple label variants (stacked) */}
      {showLastSets && lastSetsData && (
        <div style={{ marginBottom: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {lastSetsData.map((variant, vi) => (
            <div key={vi} style={{
              border: '1px solid rgba(34,211,238,0.2)',
              borderRadius: 12, overflow: 'hidden',
            }}>
              <div style={{
                background: 'rgba(34,211,238,0.07)',
                padding: '7px 12px',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 11, fontFamily: 'var(--font-display)', fontWeight: 800, color: '#22d3ee', letterSpacing: '0.06em' }}>
                    LAST SESSION
                  </span>
                  {variant.label && (
                    <span style={{
                      fontSize: 10, padding: '1px 6px', borderRadius: 6,
                      background: 'rgba(34,211,238,0.15)', color: '#22d3ee',
                      border: '1px solid rgba(34,211,238,0.3)',
                      fontFamily: 'var(--font-mono, monospace)',
                    }}>{variant.label}</span>
                  )}
                </div>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{variant.date}</span>
              </div>
              <div style={{ padding: '8px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
                {variant.sets.map((set, i) => (
                  <div key={i} style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '5px 0',
                    borderBottom: i < variant.sets.length - 1 ? '1px solid var(--border)' : 'none',
                  }}>
                    <span style={{ color: 'var(--text-muted)', fontSize: 12, minWidth: 44 }}>Set {i + 1}</span>
                    <span style={{ fontFamily: 'var(--font-display)', fontSize: 14, fontWeight: 800, color: 'var(--text)' }}>
                      {set.isBodyweight
                        ? `BW${set.weight > 0 ? ` +${set.weight}` : ''}`
                        : `${set.weight} ${set.unit || settings.unit}`}
                    </span>
                    <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
                      {set.seconds > 0 ? `${set.seconds}s` : `× ${set.reps}`}
                    </span>
                    <button
                      onClick={() => {
                        if (!set.isBodyweight) {
                          setWeight(set.weight)
                          if (ex.weightMode === 'barbell') setBarbellTarget(set.weight)
                        }
                        if (set.seconds > 0) { setUseSeconds(true); setSeconds(set.seconds) }
                        else { setUseSeconds(false); setReps(set.reps) }
                      }}
                      style={{
                        background: 'rgba(34,211,238,0.12)', border: '1px solid rgba(34,211,238,0.25)',
                        borderRadius: 8, padding: '3px 9px', fontSize: 11,
                        color: '#22d3ee', cursor: 'pointer',
                        fontFamily: 'var(--font-display)', fontWeight: 700,
                      }}
                      aria-label={`Load set ${i + 1} values`}
                    >USE</button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Progressive overload tip */}
      {overloadTip && (
        <div style={{
          marginBottom: 12,
          background: 'rgba(251,191,36,0.06)',
          border: '1px solid rgba(251,191,36,0.25)',
          borderRadius: 12, padding: '9px 14px',
          display: 'flex', alignItems: 'center', gap: 10,
        }}>
          <span style={{ fontSize: 18, flexShrink: 0 }}>📈</span>
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 12, fontWeight: 800, color: 'var(--accent)', letterSpacing: '0.05em', marginBottom: 1 }}>
              {overloadTip.label}
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 800, color: 'var(--text)' }}>
              {overloadTip.detail}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1 }}>
              {overloadTip.sub}
            </div>
          </div>
          <button
            onClick={() => {
              const bump = settings.unit === 'kg' ? 2.5 : 5
              const target = pr.weight + bump
              setWeight(target)
              setReps(pr.reps)
              setUseSeconds(false)
              if (ex.weightMode === 'barbell') setBarbellTarget(target)
            }}
            style={{
              background: 'var(--accent)', border: 'none', borderRadius: 10,
              padding: '7px 13px', fontSize: 12,
              color: '#000', cursor: 'pointer',
              fontFamily: 'var(--font-display)', fontWeight: 800, flexShrink: 0,
            }}
          >APPLY</button>
        </div>
      )}

      {/* Mode toggle */}
      <div className="toggle-pill" style={{ marginBottom: 14 }}>
        {modes.map((m, i) => (
          <button key={m}
            className={`toggle-pill-btn${ex.weightMode === m ? ' active' : ''}`}
            onClick={() => { onModeChange(ex.id, m); if (m === 'bodyweight') setWeight(0) }}
          >{modeLabels[i]}</button>
        ))}
      </div>

      {/* Weight input */}
      <div style={{ marginBottom: 14 }}>
        {ex.weightMode === 'barbell'    && <BarbellMode    barWeight={settings.barWeight} onChange={setWeight} targetWeight={barbellTarget} onPlatesChange={(l, r) => { setLeftPlates(l); setRightPlates(r) }} initialLeftPlates={leftPlates} initialRightPlates={rightPlates} />}
        {ex.weightMode === 'dumbbell'   && <DumbbellMode   value={weight} onChange={setWeight} unit={settings.unit} />}
        {ex.weightMode === 'direct'     && <DirectMode     value={weight} onChange={setWeight} unit={settings.unit} />}
        {ex.weightMode === 'machine'    && <MachineMode    value={weight} onChange={setWeight} unit={settings.unit} />}
        {ex.weightMode === 'bodyweight' && <BodyweightMode value={weight} onChange={setWeight} unit={settings.unit} />}
      </div>

      {/* Reps / Seconds toggle */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <div className="toggle-pill" style={{ width: 160 }}>
          <button
            className={`toggle-pill-btn${!useSeconds ? ' active' : ''}`}
            onClick={() => setUseSeconds(false)}
          >REPS</button>
          <button
            className={`toggle-pill-btn${useSeconds ? ' active' : ''}`}
            onClick={() => setUseSeconds(true)}
          >SECS</button>
        </div>
      </div>

      {/* Reps input */}
      {!useSeconds && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <div className="label-caps" style={{ minWidth: 40 }}>REPS</div>
          <button className="btn-icon" style={{ width: 36, height: 36, fontSize: 16 }}
            onClick={() => setReps(r => Math.max(1, r - 10))}
            aria-label="Decrease reps by 10">−−</button>
          <button className="btn-icon" style={{ width: 44, height: 44, fontSize: 22 }}
            onClick={() => setReps(r => Math.max(1, r - 1))}>−</button>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 32, fontWeight: 800, minWidth: 44, textAlign: 'center' }}>{reps}</span>
          <button className="btn-icon" style={{ width: 44, height: 44, fontSize: 22, color: 'var(--accent)' }}
            onClick={() => setReps(r => Math.min(999, r + 1))}>+</button>
          <button className="btn-icon" style={{ width: 36, height: 36, fontSize: 16, color: 'var(--accent)' }}
            onClick={() => setReps(r => Math.min(999, r + 10))}
            aria-label="Increase reps by 10">++</button>
        </div>
      )}

      {/* Seconds input */}
      {useSeconds && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <div className="label-caps" style={{ minWidth: 40 }}>SECS</div>
          <button className="btn-icon" style={{ width: 36, height: 36, fontSize: 16 }}
            onClick={() => setSeconds(s => Math.max(5, s - 15))}
            aria-label="Decrease seconds by 15">−−</button>
          <button className="btn-icon" style={{ width: 44, height: 44, fontSize: 22 }}
            onClick={() => setSeconds(s => Math.max(1, s - 5))}>−</button>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 32, fontWeight: 800, minWidth: 52, textAlign: 'center' }}>{seconds}s</span>
          <button className="btn-icon" style={{ width: 44, height: 44, fontSize: 22, color: 'var(--accent)' }}
            onClick={() => setSeconds(s => s + 5)}>+</button>
          <button className="btn-icon" style={{ width: 36, height: 36, fontSize: 16, color: 'var(--accent)' }}
            onClick={() => setSeconds(s => s + 15)}
            aria-label="Increase seconds by 15">++</button>
        </div>
      )}

      {/* Log set */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <button className="btn-primary" style={{ flex: 1 }} onClick={logSet}>
          + LOG SET
        </button>
        {lastLogTime && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 4,
            background: sinceLog > 180 ? 'rgba(34,197,94,0.15)' : 'var(--surface-2)',
            border: `1px solid ${sinceLog > 180 ? 'rgba(34,197,94,0.4)' : 'var(--border)'}`,
            borderRadius: 10, padding: '6px 10px', flexShrink: 0,
          }}>
            <span style={{ fontSize: 12 }}>⏱</span>
            <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 13,
              color: sinceLog > 180 ? '#22c55e' : 'var(--text-muted)' }}>
              {sinceLog < 60 ? `${sinceLog}s` : `${Math.floor(sinceLog / 60)}m${sinceLog % 60 > 0 ? `${sinceLog % 60}s` : ''}`}
            </span>
          </div>
        )}
      </div>

      {/* Logged sets */}
      {ex.sets.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {ex.sets.map((set, i) => (
            <div key={set.id}>
              {/* Main set row — tap left side to reload weight/reps */}
              <div style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                padding: '7px 10px', background: 'var(--surface-2)', borderRadius: 8,
              }}>
                <div
                  onClick={() => {
                    if (!set.isBodyweight) {
                      setWeight(set.weight)
                      if (ex.weightMode === 'barbell') setBarbellTarget(set.weight)
                    }
                    if (set.seconds > 0) { setUseSeconds(true); setSeconds(set.seconds) }
                    else { setUseSeconds(false); setReps(set.reps) }
                  }}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, cursor: 'pointer', minWidth: 0 }}
                  title="Tap to reload this weight & reps"
                >
                  <span style={{ color: 'var(--text-secondary)', fontSize: 13, minWidth: 50 }}>Set {i + 1}</span>
                  <span style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 700 }}>
                    {set.isBodyweight
                      ? `BW${set.weight > 0 ? ` +${set.weight}${set.unit}` : ''}`
                      : `${set.weight} ${set.unit || settings.unit}`}
                    {set.seconds != null && set.seconds > 0
                      ? ` · ${set.seconds}s`
                      : ` × ${set.reps}`}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <button
                    onClick={() => {
                      setDropState({ setId: set.id })
                      setDropWeight(Math.max(0, set.weight - 10))
                      setDropReps(4)
                    }}
                    style={{ background: 'none', border: 'none', color: 'var(--accent)', cursor: 'pointer', padding: '4px 6px', fontSize: 13, fontFamily: 'var(--font-display)', fontWeight: 800 }}
                    aria-label="Add drop set"
                    title="Add drop set"
                  >↓DS</button>
                  <button style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: '4px 8px', fontSize: 16 }}
                    onClick={() => onRemoveSet(ex.id, set.id)} aria-label="Remove set">✕</button>
                </div>
              </div>

              {/* Drop sets */}
              {(set.drops || []).map((drop, di) => (
                <div key={di} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '5px 10px 5px 24px',
                  background: 'rgba(251,191,36,0.06)',
                  borderLeft: '2px solid rgba(251,191,36,0.4)',
                  borderRadius: '0 6px 6px 0',
                  marginTop: 2,
                }}>
                  <span style={{ color: 'var(--accent)', fontSize: 11, fontFamily: 'var(--font-display)', fontWeight: 800, minWidth: 50 }}>↓ DROP {di + 1}</span>
                  <span style={{ fontFamily: 'var(--font-display)', fontSize: 14, fontWeight: 700, color: 'var(--text-secondary)' }}>
                    {drop.weight} {drop.unit || settings.unit} × {drop.reps}
                  </span>
                  <button style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: '4px 8px', fontSize: 14 }}
                    onClick={() => onRemoveDrop(ex.id, set.id, di)} aria-label="Remove drop">✕</button>
                </div>
              ))}

              {/* Inline drop input */}
              {dropState?.setId === set.id && (
                <div style={{
                  marginTop: 4, padding: '10px 12px',
                  background: 'rgba(251,191,36,0.08)',
                  border: '1px solid rgba(251,191,36,0.35)',
                  borderRadius: 10,
                }}>
                  <div style={{ fontSize: 11, fontFamily: 'var(--font-display)', fontWeight: 800, color: 'var(--accent)', letterSpacing: '0.06em', marginBottom: 8 }}>
                    ↓ DROP SET
                  </div>
                  <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 10 }}>
                    {/* Weight */}
                    <div style={{ flex: 1 }}>
                      <div className="label-caps" style={{ fontSize: 10, marginBottom: 4 }}>WEIGHT ({settings.unit})</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <button className="btn-icon" style={{ width: 34, height: 34, fontSize: 18 }}
                          onClick={() => setDropWeight(w => Math.max(0, Math.round((w - 5) * 10) / 10))}>−</button>
                        <input
                          type="number"
                          min="0"
                          step="2.5"
                          value={dropWeight}
                          onChange={e => {
                            const v = parseFloat(e.target.value)
                            if (!isNaN(v) && v >= 0) setDropWeight(Math.round(v * 10) / 10)
                          }}
                          style={{
                            width: 60, textAlign: 'center',
                            fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800,
                            background: 'transparent', border: 'none',
                            borderBottom: '2px solid var(--accent)', borderRadius: 0,
                            color: 'var(--text)', padding: '2px 4px',
                          }}
                        />
                        <button className="btn-icon" style={{ width: 34, height: 34, fontSize: 18, color: 'var(--accent)' }}
                          onClick={() => setDropWeight(w => Math.round((w + 5) * 10) / 10)}>+</button>
                      </div>
                    </div>
                    {/* Reps */}
                    <div style={{ flex: 1 }}>
                      <div className="label-caps" style={{ fontSize: 10, marginBottom: 4 }}>REPS</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <button className="btn-icon" style={{ width: 34, height: 34, fontSize: 18 }}
                          onClick={() => setDropReps(r => Math.max(1, r - 1))}>−</button>
                        <input
                          type="number"
                          min="1"
                          max="999"
                          step="1"
                          value={dropReps}
                          onChange={e => {
                            const v = parseInt(e.target.value, 10)
                            if (!isNaN(v) && v >= 1 && v <= 999) setDropReps(v)
                          }}
                          style={{
                            width: 52, textAlign: 'center',
                            fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800,
                            background: 'transparent', border: 'none',
                            borderBottom: '2px solid var(--accent)', borderRadius: 0,
                            color: 'var(--text)', padding: '2px 4px',
                          }}
                        />
                        <button className="btn-icon" style={{ width: 34, height: 34, fontSize: 18, color: 'var(--accent)' }}
                          onClick={() => setDropReps(r => Math.min(999, r + 1))}>+</button>
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn-secondary" style={{ flex: 1, padding: '8px', fontSize: 12 }}
                      onClick={() => setDropState(null)}>CANCEL</button>
                    <button className="btn-primary" style={{ flex: 2, padding: '8px', fontSize: 12 }}
                      onClick={() => {
                        onAddDrop(ex.id, set.id, { weight: dropWeight, reps: dropReps, unit: set.unit || settings.unit })
                        setDropState(null)
                      }}>
                      LOG DROP
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Exercise duration badge (shown when timestamp data is available) */}
      {exDuration !== null && exDuration > 0 && (
        <div style={{
          marginTop: 8, display: 'flex', alignItems: 'center', gap: 5,
          color: 'var(--text-muted)', fontSize: 11,
        }}>
          <span>⏱</span>
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>
            {exDuration}m on this exercise
          </span>
        </div>
      )}

      {/* Add to superset button (only on standalone exercises) */}
      {!compact && !ex.supersetId && onAddToSuperset && (
        <button
          onClick={() => onAddToSuperset(ex.id)}
          style={{
            marginTop: 10, width: '100%', background: 'none',
            border: '1px dashed rgba(251,191,36,0.4)', borderRadius: 10,
            color: 'var(--accent)', fontFamily: 'var(--font-display)', fontWeight: 700,
            fontSize: 12, padding: '7px', cursor: 'pointer', letterSpacing: '0.04em',
          }}
        >
          ⚡ PAIR AS SUPERSET
        </button>
      )}
    </div>
  )
}

// ── Superset card: two exercises side-by-side tabs ────────────────────────────
function SupersetLogger({ exercises, settings, workoutId, onAddSet, onRemoveSet, onAddDrop, onRemoveDrop, onRemoveExercise, onModeChange, onUnlinkSuperset, onLabelChange, liveDurations = {} }) {
  const [activeIdx, setActiveIdx] = useState(0)
  const active = exercises[activeIdx]

  // Count completed rounds (min sets across both exercises)
  const minSets = Math.min(...exercises.map(e => e.sets.length))

  return (
    <div style={{
      marginBottom: 12,
      border: '2px solid rgba(251,191,36,0.5)',
      borderRadius: 16,
      overflow: 'hidden',
    }}>
      {/* Superset header */}
      <div style={{
        background: 'rgba(251,191,36,0.08)',
        padding: '8px 14px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 16 }}>⚡</span>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 13, fontWeight: 800, color: 'var(--accent)', letterSpacing: '0.06em' }}>
            SUPERSET
          </span>
          {minSets > 0 && (
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{minSets} round{minSets !== 1 ? 's' : ''} done</span>
          )}
        </div>
        <div style={{ display: 'flex', gap: 6, fontSize: 12, color: 'var(--text-muted)' }}>
          {exercises.map((e, i) => (
            <span key={e.id}>{i > 0 ? ' + ' : ''}{e.sets.length} sets</span>
          ))}
        </div>
      </div>

      {/* Tab selector */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--border)' }}>
        {exercises.map((e, i) => (
          <button
            key={e.id}
            onClick={() => setActiveIdx(i)}
            style={{
              flex: 1, padding: '10px 8px', border: 'none', cursor: 'pointer',
              background: activeIdx === i ? 'var(--surface)' : 'transparent',
              borderBottom: activeIdx === i ? '2px solid var(--accent)' : '2px solid transparent',
              fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 13,
              color: activeIdx === i ? 'var(--accent)' : 'var(--text-muted)',
              textTransform: 'uppercase', letterSpacing: '0.03em',
              transition: 'all 0.15s',
            }}
          >
            <span style={{
              display: 'inline-block', width: 18, height: 18, lineHeight: '18px', borderRadius: 4,
              background: activeIdx === i ? 'var(--accent)' : 'var(--surface-2)',
              color: activeIdx === i ? '#000' : 'var(--text-muted)',
              fontSize: 11, fontWeight: 800, marginRight: 6, textAlign: 'center',
            }}>{String.fromCharCode(65 + i)}</span>
            {e.name.length > 14 ? e.name.slice(0, 13) + '…' : e.name}
          </button>
        ))}
      </div>

      {/* Active exercise panel */}
      <div style={{ padding: '14px' }}>
        <ExerciseLogger
          key={active.id}
          ex={active}
          settings={settings}
          workoutId={workoutId}
          onAddSet={onAddSet}
          onRemoveSet={onRemoveSet}
          onAddDrop={onAddDrop}
          onRemoveDrop={onRemoveDrop}
          onRemoveExercise={onRemoveExercise}
          onModeChange={onModeChange}
          onUnlinkSuperset={onUnlinkSuperset}
          onLabelChange={onLabelChange}
          compact={true}
          labelPrefix={String.fromCharCode(65 + activeIdx)}
          exDuration={liveDurations[active.id] ?? null}
        />
      </div>

      {/* Switch arrow: tap to flip to next exercise */}
      {exercises.length > 1 && (
        <button
          onClick={() => setActiveIdx(i => (i + 1) % exercises.length)}
          style={{
            width: '100%', padding: '10px', border: 'none',
            background: 'rgba(251,191,36,0.06)', cursor: 'pointer',
            fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 13,
            color: 'var(--accent)', letterSpacing: '0.05em',
            borderTop: '1px solid rgba(251,191,36,0.2)',
          }}
        >
          ↕ SWITCH TO {exercises[(activeIdx + 1) % exercises.length].name.toUpperCase()}
        </button>
      )}
    </div>
  )
}

// ── Superset picker sheet ─────────────────────────────────────────────────────
function SupersetPickerSheet({ sourceExId, exercises, allExercises, onPick, onPickNew, onClose }) {
  const [tab, setTab] = useState('session') // 'session' | 'all'
  const [search, setSearch] = useState('')

  const sessionCandidates = exercises.filter(e => e.id !== sourceExId)

  // All exercises: built-in + custom, excluding the source exercise by name
  const sourceName = exercises.find(e => e.id === sourceExId)?.name
  const sessionNames = new Set(exercises.map(e => e.name))
  const filteredAll = (allExercises || [])
    .filter(e => e.name !== sourceName)
    .filter(e => !search.trim() || e.name.toLowerCase().includes(search.toLowerCase()))

  const tabStyle = (active) => ({
    flex: 1, padding: '8px 0', background: 'none', border: 'none',
    borderBottom: active ? '2px solid var(--accent)' : '2px solid transparent',
    fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 13,
    color: active ? 'var(--accent)' : 'var(--text-muted)',
    cursor: 'pointer', letterSpacing: '0.05em', textTransform: 'uppercase',
  })

  return (
    <BottomSheet onClose={onClose} contentStyle={{ maxHeight: '85dvh', display: 'flex', flexDirection: 'column', padding: 0 }}>
      <div style={{ padding: '16px 16px 0' }}>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800, textTransform: 'uppercase', marginBottom: 4 }}>
          ⚡ Pair as Superset
        </div>
        <div style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 12 }}>
          Pick which exercise to superset with
        </div>
        {/* Tabs */}
        <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', marginBottom: 12 }}>
          <button style={tabStyle(tab === 'session')} onClick={() => setTab('session')}>Current Session</button>
          <button style={tabStyle(tab === 'all')} onClick={() => setTab('all')}>All Exercises</button>
        </div>
        {tab === 'all' && (
          <input
            type="search"
            placeholder="Search exercises…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ width: '100%', boxSizing: 'border-box', fontSize: 14, marginBottom: 10 }}
            autoFocus
          />
        )}
      </div>

      <div style={{ overflowY: 'auto', flex: 1, padding: '0 16px 16px' }}>
        {tab === 'session' ? (
          sessionCandidates.length === 0 ? (
            <div style={{ padding: '24px 0', textAlign: 'center' }}>
              <div style={{ fontSize: 32, marginBottom: 10 }}>➕</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: 14, marginBottom: 6 }}>
                No other exercises in this workout yet
              </div>
              <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                Switch to "All Exercises" to add and pair a new one
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {sessionCandidates.map(e => (
                <button
                  key={e.id}
                  onClick={() => { onPick(e.id); onClose() }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 12,
                    background: 'var(--surface)', border: '1px solid var(--border)',
                    borderRadius: 12, padding: '12px 14px', cursor: 'pointer', textAlign: 'left',
                  }}
                >
                  <div style={{
                    width: 40, height: 40, borderRadius: 10,
                    background: MUSCLE_COLORS[e.muscle] || 'var(--surface-2)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18,
                  }}>
                    {MUSCLE_ICONS_PNG[e.muscle]
                      ? <img src={MUSCLE_ICONS_PNG[e.muscle]} alt={e.muscle} style={{ width: 26, height: 26, objectFit: 'contain' }} />
                      : '🏋️'}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 800, textTransform: 'uppercase', color: 'var(--text)' }}>{e.name}</div>
                    <div style={{ color: 'var(--text-secondary)', fontSize: 12 }}>{e.muscle}{e.supersetId ? ' · already in superset' : ''}</div>
                  </div>
                  <span style={{ color: 'var(--accent)', fontSize: 22, fontWeight: 800 }}>⚡</span>
                </button>
              ))}
            </div>
          )
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {filteredAll.length === 0 && (
              <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 13, padding: '24px 0' }}>
                No exercises found
              </div>
            )}
            {filteredAll.map(e => {
              const alreadyInSession = sessionNames.has(e.name) && e.name !== sourceName
              return (
                <button
                  key={e.name}
                  onClick={() => {
                    if (alreadyInSession) {
                      // pair with existing session instance by ID
                      const sessionEx = exercises.find(ex => ex.name === e.name && ex.id !== sourceExId)
                      if (sessionEx) { onPick(sessionEx.id); onClose() }
                    } else {
                      onPickNew(e); onClose()
                    }
                  }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 12,
                    background: alreadyInSession ? 'rgba(251,191,36,0.06)' : 'var(--surface)',
                    border: alreadyInSession ? '1px solid rgba(251,191,36,0.3)' : '1px solid var(--border)',
                    borderRadius: 12, padding: '10px 14px', cursor: 'pointer', textAlign: 'left',
                  }}
                >
                  <div style={{
                    width: 36, height: 36, borderRadius: 8,
                    background: MUSCLE_COLORS[e.muscle] || 'var(--surface-2)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16,
                    flexShrink: 0,
                  }}>
                    {MUSCLE_ICONS_PNG[e.muscle]
                      ? <img src={MUSCLE_ICONS_PNG[e.muscle]} alt={e.muscle} style={{ width: 24, height: 24, objectFit: 'contain' }} />
                      : '🏋️'}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: 14, fontWeight: 800, textTransform: 'uppercase', color: 'var(--text)' }}>{e.name}</div>
                    <div style={{ color: 'var(--text-secondary)', fontSize: 11 }}>
                      {e.muscle}{alreadyInSession ? ' · in session' : ''}
                    </div>
                  </div>
                  <span style={{ color: 'var(--accent)', fontSize: 18, fontWeight: 800, flexShrink: 0 }}>⚡</span>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </BottomSheet>
  )
}

// ── GPS Running Tracker with Run/Walk Interval Timer ─────────────────────────

function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371000 // meters
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLon = (lon2 - lon1) * Math.PI / 180
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180) * Math.cos(lat2*Math.PI/180) * Math.sin(dLon/2)**2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a))
}

function beep(freq = 880, duration = 0.15, vol = 0.4) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.frequency.value = freq
    gain.gain.setValueAtTime(vol, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration)
    osc.start(ctx.currentTime)
    osc.stop(ctx.currentTime + duration)
  } catch {}
}

function RunningLogger({ onFinish, settings, sport = 'running' }) {
  const isWalking = sport === 'walking'
  const isMetric = settings.unit === 'kg'
  const distLabel = isMetric ? 'km' : 'mi'
  const distFactor = isMetric ? 0.001 : 0.000621371

  // Outdoor vs Treadmill mode
  const [treadmill, setTreadmill] = useState(false)

  // GPS state (outdoor)
  const [distM, setDistM] = useState(0) // meters
  const [speedMs, setSpeedMs] = useState(0) // m/s
  const [gpsError, setGpsError] = useState(null)
  const [gpsReady, setGpsReady] = useState(false)
  const [tracking, setTracking] = useState(false)
  const lastCoordRef = useRef(null)
  const watchIdRef = useRef(null)

  // Treadmill state
  const [treadmillSpeed, setTreadmillSpeed] = useState(isMetric ? 5.0 : 3.0) // km/h or mph
  const [treadmillDist, setTreadmillDist] = useState(0) // in distLabel units
  const [treadmillRunning, setTreadmillRunning] = useState(false)
  const treadmillTickRef = useRef(null)
  const treadmillSpeedRef = useRef(treadmillSpeed)

  // keep ref in sync
  useEffect(() => { treadmillSpeedRef.current = treadmillSpeed }, [treadmillSpeed])

  // Interval timer config
  const [intervalEnabled, setIntervalEnabled] = useState(false)
  const [runMinutes, setRunMinutes] = useState(4)
  const [walkMinutes, setWalkMinutes] = useState(2)

  // Interval timer state
  const [phase, setPhase] = useState('run') // 'run' | 'walk'
  const [phaseSecsLeft, setPhaseSecsLeft] = useState(null)
  const phaseRef = useRef('run')
  const phaseSecsRef = useRef(null)
  const intervalTickRef = useRef(null)

  // Notes
  const [notes, setNotes] = useState('')

  // Derived for outdoor
  const paceDisplay = speedMs > 0.3
    ? (() => {
        const secsPerDist = 1 / (speedMs * distFactor)
        const mins = Math.floor(secsPerDist / 60)
        const secs = Math.floor(secsPerDist % 60)
        return `${mins}:${String(secs).padStart(2,'0')} /${distLabel}`
      })()
    : '—'
  const distDisplay = (distM * distFactor).toFixed(2)
  const speedDisplay = isMetric
    ? (speedMs * 3.6).toFixed(1) + ' km/h'
    : (speedMs * 2.237).toFixed(1) + ' mph'

  // Treadmill pace derived from set speed
  const treadmillPaceDisplay = treadmillSpeed > 0
    ? (() => {
        const secsPerDist = 60 / treadmillSpeed // speed is already in dist-units/hr
        const mins = Math.floor(secsPerDist)
        const secs = Math.round((secsPerDist - mins) * 60)
        return `${mins}:${String(secs).padStart(2,'0')} /${distLabel}`
      })()
    : '—'

  // Interval timer
  function startIntervalTimer(initialPhase = 'run') {
    const secs = (initialPhase === 'run' ? runMinutes : walkMinutes) * 60
    phaseRef.current = initialPhase
    phaseSecsRef.current = secs
    setPhase(initialPhase)
    setPhaseSecsLeft(secs)
    clearInterval(intervalTickRef.current)
    intervalTickRef.current = setInterval(() => {
      phaseSecsRef.current -= 1
      setPhaseSecsLeft(phaseSecsRef.current)
      if (phaseSecsRef.current <= 0) {
        const next = phaseRef.current === 'run' ? 'walk' : 'run'
        const nextSecs = (next === 'run' ? runMinutes : walkMinutes) * 60
        phaseRef.current = next
        phaseSecsRef.current = nextSecs
        setPhase(next)
        setPhaseSecsLeft(nextSecs)
        if (next === 'run') {
          beep(1046, 0.18, 0.5); setTimeout(() => beep(1046, 0.18, 0.5), 250)
        } else {
          beep(523, 0.3, 0.4)
        }
      }
    }, 1000)
  }

  // Outdoor GPS
  function startTracking() {
    if (!navigator.geolocation) { setGpsError('GPS not supported on this device'); return }
    setTracking(true); setGpsReady(false)
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsReady(true); setGpsError(null)
        const { latitude, longitude, speed } = pos.coords
        setSpeedMs(speed || 0)
        if (lastCoordRef.current) {
          const d = haversine(lastCoordRef.current.lat, lastCoordRef.current.lon, latitude, longitude)
          setDistM(prev => prev + d)
        }
        lastCoordRef.current = { lat: latitude, lon: longitude }
      },
      (err) => { setGpsError(err.message); setGpsReady(false) },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 }
    )
    if (intervalEnabled) { startIntervalTimer('run'); beep(1046, 0.18, 0.5); setTimeout(() => beep(1046, 0.18, 0.5), 250) }
  }

  function stopTracking() {
    setTracking(false)
    if (watchIdRef.current != null) { navigator.geolocation.clearWatch(watchIdRef.current); watchIdRef.current = null }
    clearInterval(intervalTickRef.current); setPhaseSecsLeft(null)
  }

  // Treadmill start/stop
  function startTreadmill() {
    setTreadmillRunning(true)
    // accumulate distance every second based on set speed
    treadmillTickRef.current = setInterval(() => {
      // speed in dist-units/hr → per second: speed / 3600
      setTreadmillDist(prev => prev + treadmillSpeedRef.current / 3600)
    }, 1000)
    if (intervalEnabled) { startIntervalTimer('run'); beep(1046, 0.18, 0.5); setTimeout(() => beep(1046, 0.18, 0.5), 250) }
  }

  function stopTreadmill() {
    setTreadmillRunning(false)
    clearInterval(treadmillTickRef.current)
    clearInterval(intervalTickRef.current); setPhaseSecsLeft(null)
  }

  useEffect(() => () => {
    if (watchIdRef.current != null) navigator.geolocation.clearWatch(watchIdRef.current)
    clearInterval(intervalTickRef.current)
    clearInterval(treadmillTickRef.current)
  }, [])

  const isActive = treadmill ? treadmillRunning : tracking
  const phaseColor = phase === 'run' ? 'var(--accent)' : 'var(--cyan, #22d3ee)'

  return (
    <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* Outdoor / Treadmill toggle */}
      <div className="toggle-pill">
        <button
          className={`toggle-pill-btn${!treadmill ? ' active' : ''}`}
          onClick={() => { if (isActive) return; setTreadmill(false) }}
        >🛰️ Outdoor</button>
        <button
          className={`toggle-pill-btn${treadmill ? ' active' : ''}`}
          onClick={() => { if (isActive) return; setTreadmill(true) }}
        >🏃 Treadmill</button>
      </div>

      {/* ── OUTDOOR mode ─────────────────────────────────────────────────── */}
      {!treadmill && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="card" style={{ textAlign: 'center' }}>
              <div className="label-caps" style={{ fontSize: 10 }}>DISTANCE</div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 36, fontWeight: 800, color: 'var(--accent)' }}>{distDisplay}</div>
              <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>{distLabel}</div>
            </div>
            <div className="card" style={{ textAlign: 'center' }}>
              <div className="label-caps" style={{ fontSize: 10 }}>PACE</div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: tracking ? 22 : 28, fontWeight: 800, marginTop: 4 }}>{paceDisplay}</div>
            </div>
            <div className="card" style={{ textAlign: 'center' }}>
              <div className="label-caps" style={{ fontSize: 10 }}>SPEED</div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, marginTop: 4 }}>{tracking ? speedDisplay : '—'}</div>
            </div>
            <div className="card" style={{ textAlign: 'center' }}>
              <div className="label-caps" style={{ fontSize: 10 }}>GPS</div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 800, marginTop: 4, color: gpsError ? 'var(--danger)' : gpsReady ? '#22c55e' : 'var(--text-muted)' }}>
                {gpsError ? 'ERROR' : gpsReady ? 'LOCKED' : tracking ? 'SEARCHING…' : 'OFF'}
              </div>
            </div>
          </div>
          {gpsError && (
            <div style={{ color: 'var(--danger)', fontSize: 12, padding: '8px 12px', background: 'rgba(239,68,68,0.1)', borderRadius: 10 }}>{gpsError}</div>
          )}
          {!tracking ? (
            <button className="btn-primary" style={{ fontSize: 18, padding: '16px' }} onClick={startTracking}>🛰️ START TRACKING</button>
          ) : (
            <button onClick={stopTracking} style={{ background: 'rgba(239,68,68,0.15)', color: 'var(--danger)', border: '1px solid var(--danger)', borderRadius: 14, padding: '14px', fontSize: 16, fontFamily: 'var(--font-display)', fontWeight: 800, cursor: 'pointer', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              ⏹ PAUSE TRACKING
            </button>
          )}
          {distM > 0 && !tracking && (
            <button onClick={() => { setDistM(0); lastCoordRef.current = null }} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 13, cursor: 'pointer' }}>
              Reset distance
            </button>
          )}
        </>
      )}

      {/* ── TREADMILL mode ───────────────────────────────────────────────── */}
      {treadmill && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="card" style={{ textAlign: 'center' }}>
              <div className="label-caps" style={{ fontSize: 10 }}>DISTANCE</div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 36, fontWeight: 800, color: 'var(--accent)' }}>{treadmillDist.toFixed(2)}</div>
              <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>{distLabel}</div>
            </div>
            <div className="card" style={{ textAlign: 'center' }}>
              <div className="label-caps" style={{ fontSize: 10 }}>PACE</div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, marginTop: 4 }}>{treadmillPaceDisplay}</div>
            </div>
          </div>

          {/* Speed control */}
          <div className="card">
            <div className="label-caps" style={{ marginBottom: 10 }}>SPEED ({distLabel}/h)</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, justifyContent: 'center' }}>
              <button className="btn-icon" style={{ width: 48, height: 48, fontSize: 24 }}
                onClick={() => setTreadmillSpeed(s => Math.max(0.5, parseFloat((s - 0.5).toFixed(1))))}>−</button>
              <div style={{ textAlign: 'center', minWidth: 90 }}>
                <input
                  type="number"
                  value={treadmillSpeed}
                  step="0.5"
                  min="0.5"
                  max="30"
                  onChange={e => setTreadmillSpeed(Math.max(0.5, parseFloat(e.target.value) || 0.5))}
                  style={{
                    width: 80, textAlign: 'center', fontSize: 36,
                    fontFamily: 'var(--font-display)', fontWeight: 800,
                    background: 'transparent', border: 'none',
                    borderBottom: '2px solid var(--accent)', borderRadius: 0,
                    color: 'var(--text)', padding: '4px',
                  }}
                />
                <div style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 2 }}>{distLabel}/h</div>
              </div>
              <button className="btn-icon" style={{ width: 48, height: 48, fontSize: 24, color: 'var(--accent)' }}
                onClick={() => setTreadmillSpeed(s => parseFloat((s + 0.5).toFixed(1)))}>+</button>
            </div>
          </div>

          {!treadmillRunning ? (
            <button className="btn-primary" style={{ fontSize: 18, padding: '16px' }} onClick={startTreadmill}>▶ START</button>
          ) : (
            <button onClick={stopTreadmill} style={{ background: 'rgba(239,68,68,0.15)', color: 'var(--danger)', border: '1px solid var(--danger)', borderRadius: 14, padding: '14px', fontSize: 16, fontFamily: 'var(--font-display)', fontWeight: 800, cursor: 'pointer', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              ⏹ PAUSE
            </button>
          )}
          {treadmillDist > 0 && !treadmillRunning && (
            <button onClick={() => setTreadmillDist(0)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 13, cursor: 'pointer' }}>
              Reset distance
            </button>
          )}
        </>
      )}

      {/* Interval timer display (shared) */}
      {isActive && intervalEnabled && phaseSecsLeft !== null && (
        <div style={{
          background: phase === 'run' ? 'rgba(251,191,36,0.12)' : 'rgba(34,211,238,0.12)',
          border: `2px solid ${phaseColor}`,
          borderRadius: 16, padding: '16px 20px', textAlign: 'center',
        }}>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 13, fontWeight: 800, letterSpacing: '0.1em', color: phaseColor, marginBottom: 4 }}>
            {isWalking
              ? (phase === 'run' ? '🚶 WALK' : '⏸ REST')
              : (phase === 'run' ? '🏃 RUN' : '🚶 WALK')}
          </div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 56, fontWeight: 800, color: phaseColor, lineHeight: 1 }}>
            {fmtTime(phaseSecsLeft)}
          </div>
          <div style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 6 }}>
            Next: {isWalking
              ? (phase === 'run' ? `${walkMinutes}m rest` : `${runMinutes}m walk`)
              : (phase === 'run' ? `${walkMinutes}m walk` : `${runMinutes}m run`)}
          </div>
        </div>
      )}

      {/* Interval config (shared) */}
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: intervalEnabled ? 14 : 0 }}>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 800, textTransform: 'uppercase' }}>
            {isWalking ? 'Walk/Rest Intervals' : 'Run/Walk Intervals'}
          </div>
          <button
            onClick={() => !isActive && setIntervalEnabled(v => !v)}
            aria-pressed={intervalEnabled}
            aria-label="Toggle intervals"
            style={{
              width: 48, height: 28, borderRadius: 14, border: 'none', cursor: isActive ? 'default' : 'pointer',
              background: intervalEnabled ? 'var(--accent)' : 'var(--surface-2)',
              position: 'relative', transition: 'background 0.2s', opacity: isActive ? 0.6 : 1,
            }}
          >
            <div style={{
              width: 20, height: 20, borderRadius: '50%', background: '#fff',
              position: 'absolute', top: 4, left: intervalEnabled ? 24 : 4,
              transition: 'left 0.2s', boxShadow: '0 1px 4px rgba(0,0,0,0.4)',
            }} />
          </button>
        </div>
        {intervalEnabled && (
          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ flex: 1 }}>
              <div className="label-caps" style={{ fontSize: 10, marginBottom: 6 }}>{isWalking ? '🚶 WALK (min)' : '🏃 RUN (min)'}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button className="btn-icon" style={{ width: 36, height: 36 }}
                  onClick={() => !isActive && setRunMinutes(m => Math.max(1, m - 1))} disabled={isActive}>−</button>
                <span style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 800, minWidth: 28, textAlign: 'center' }}>{runMinutes}</span>
                <button className="btn-icon" style={{ width: 36, height: 36, color: 'var(--accent)' }}
                  onClick={() => !isActive && setRunMinutes(m => Math.min(60, m + 1))} disabled={isActive}>+</button>
              </div>
            </div>
            <div style={{ flex: 1 }}>
              <div className="label-caps" style={{ fontSize: 10, marginBottom: 6 }}>{isWalking ? '⏸ REST (min)' : '🚶 WALK (min)'}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button className="btn-icon" style={{ width: 36, height: 36 }}
                  onClick={() => !isActive && setWalkMinutes(m => Math.max(1, m - 1))} disabled={isActive}>−</button>
                <span style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 800, minWidth: 28, textAlign: 'center' }}>{walkMinutes}</span>
                <button className="btn-icon" style={{ width: 36, height: 36, color: 'var(--accent)' }}
                  onClick={() => !isActive && setWalkMinutes(m => Math.min(60, m + 1))} disabled={isActive}>+</button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Notes */}
      <div>
        <div className="label-caps" style={{ marginBottom: 6 }}>NOTES</div>
        <textarea rows={2} placeholder="How did it go?" value={notes} onChange={e => setNotes(e.target.value)} />
      </div>

      <button className="btn-primary" onClick={() => {
        if (treadmill) { stopTreadmill(); onFinish({ distance: treadmillDist, distanceUnit: distLabel, treadmill: true, notes }) }
        else { stopTracking(); onFinish({ distance: distM * distFactor, distanceUnit: distLabel, notes }) }
      }}>
        {isWalking ? 'FINISH WALK' : 'FINISH RUN'}
      </button>
    </div>
  )
}

// ── Volleyball logger ─────────────────────────────────────────────────────────
const OPTION_DRILLS = [
  'Serve Receive', 'Setting', 'Spike', 'Block', 'Dig', 'Serve', 'Back Row Attack',
  'Libero Defense', 'Transition', 'Free Ball', 'Tip', 'Jump Serve', 'Float Serve',
]

function VolleyballLogger({ session, onPatch, onFinish }) {
  // Initialise from persisted session draft so state survives app restarts
  const [mode, setMode] = useState(session.vb_mode || 'match')

  // Match state — restored from session if available
  const [sets, setSets] = useState(session.vb_sets || [{ myScore: '', theirScore: '' }])
  const [teamName, setTeamName] = useState(session.vb_teamName || '')
  const [opponentName, setOpponentName] = useState(session.vb_opponentName || '')

  // Option training state — restored from session if available
  const [drills, setDrills] = useState(session.vb_drills || [{ name: '', reps: '', notes: '' }])
  const [intensity, setIntensity] = useState(session.vb_intensity ?? 7)

  const [notes, setNotes] = useState(session.vb_notes || '')

  // Persist all volleyball state into the session on every change
  function patch(partial) {
    onPatch(partial)
  }

  // Match helpers
  function updateSet(i, field, val) {
    setSets(prev => {
      const next = prev.map((s, idx) => idx === i ? { ...s, [field]: val } : s)
      patch({ vb_sets: next })
      return next
    })
  }
  function addSet() {
    setSets(prev => {
      const next = [...prev, { myScore: '', theirScore: '' }]
      patch({ vb_sets: next })
      return next
    })
  }
  function removeSet(i) {
    setSets(prev => {
      const next = prev.filter((_, idx) => idx !== i)
      patch({ vb_sets: next })
      return next
    })
  }

  function handleTeamName(val) { setTeamName(val); patch({ vb_teamName: val }) }
  function handleOpponentName(val) { setOpponentName(val); patch({ vb_opponentName: val }) }
  function handleMode(val) { setMode(val); patch({ vb_mode: val }) }
  function handleNotes(val) { setNotes(val); patch({ vb_notes: val }) }
  function handleIntensity(val) { setIntensity(val); patch({ vb_intensity: val }) }

  // Drill helpers
  function updateDrill(i, field, val) {
    setDrills(prev => {
      const next = prev.map((d, idx) => idx === i ? { ...d, [field]: val } : d)
      patch({ vb_drills: next })
      return next
    })
  }
  function addDrill() {
    setDrills(prev => {
      const next = [...prev, { name: '', reps: '', notes: '' }]
      patch({ vb_drills: next })
      return next
    })
  }
  function removeDrill(i) {
    setDrills(prev => {
      const next = prev.filter((_, idx) => idx !== i)
      patch({ vb_drills: next })
      return next
    })
  }

  const validSets = sets.filter(s => s.myScore !== '' && s.theirScore !== '')
  const mySetsWon = validSets.filter(s => Number(s.myScore) > Number(s.theirScore)).length
  const theirSetsWon = validSets.filter(s => Number(s.theirScore) > Number(s.myScore)).length
  const matchResult = validSets.length === 0 ? null : mySetsWon > theirSetsWon ? 'WIN' : theirSetsWon > mySetsWon ? 'LOSS' : 'DRAW'

  function handleFinish() {
    if (mode === 'match') {
      const scoreStr = validSets.map(s => `${s.myScore}-${s.theirScore}`).join(', ')
      onFinish({
        sets, score: scoreStr,
        opponent: opponentName || undefined,
        team: teamName || undefined,
        setsWon: mySetsWon, setsLost: theirSetsWon,
        matchResult, notes,
      })
    } else {
      const validDrills = drills.filter(d => d.name.trim())
      const scoreStr = validDrills.map(d => `${d.name}${d.reps ? ` ×${d.reps}` : ''}`).join(', ')
      onFinish({
        drills: validDrills, score: scoreStr,
        intensity, notes,
        matchResult: 'TRAINING',
      })
    }
  }

  return (
    <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>

      {/* Mode toggle */}
      <div className="toggle-pill">
        <button className={`toggle-pill-btn${mode === 'match' ? ' active' : ''}`} onClick={() => handleMode('match')}>🏐 Match</button>
        <button className={`toggle-pill-btn${mode === 'option' ? ' active' : ''}`} onClick={() => handleMode('option')}>🎯 Option Training</button>
      </div>

      {mode === 'match' ? (
        <>
          {/* Teams */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <div className="label-caps" style={{ marginBottom: 6 }}>YOUR TEAM</div>
              <input type="text" placeholder="Us" value={teamName} onChange={e => handleTeamName(e.target.value)} />
            </div>
            <div>
              <div className="label-caps" style={{ marginBottom: 6 }}>OPPONENT</div>
              <input type="text" placeholder="Them" value={opponentName} onChange={e => handleOpponentName(e.target.value)} />
            </div>
          </div>

          {/* Match result summary */}
          {matchResult && (
            <div style={{
              textAlign: 'center', borderRadius: 14, padding: '12px 0',
              background: matchResult === 'WIN' ? 'rgba(34,197,94,0.12)' : matchResult === 'LOSS' ? 'rgba(239,68,68,0.12)' : 'rgba(251,191,36,0.1)',
              border: `1px solid ${matchResult === 'WIN' ? 'rgba(34,197,94,0.4)' : matchResult === 'LOSS' ? 'rgba(239,68,68,0.4)' : 'rgba(251,191,36,0.3)'}`,
            }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, color: matchResult === 'WIN' ? '#22c55e' : matchResult === 'LOSS' ? '#ef4444' : 'var(--accent)' }}>
                {matchResult === 'WIN' ? '🏆 WIN' : matchResult === 'LOSS' ? '😤 LOSS' : '🤝 DRAW'}
              </div>
              <div style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 2 }}>Sets: {mySetsWon} – {theirSetsWon}</div>
            </div>
          )}

          {/* Sets/Games */}
          <div>
            <div className="label-caps" style={{ marginBottom: 8 }}>SETS / GAMES</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {sets.map((s, i) => (
                <div key={i} style={{
                  display: 'grid', gridTemplateColumns: '28px 1fr auto 1fr 28px', alignItems: 'center', gap: 8,
                  background: 'var(--surface)', borderRadius: 10, padding: '8px 10px',
                  border: s.myScore !== '' && s.theirScore !== ''
                    ? `1px solid ${Number(s.myScore) > Number(s.theirScore) ? 'rgba(34,197,94,0.5)' : Number(s.theirScore) > Number(s.myScore) ? 'rgba(239,68,68,0.4)' : 'rgba(251,191,36,0.3)'}`
                    : '1px solid var(--border)',
                }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 12, fontWeight: 800, color: 'var(--text-muted)', textAlign: 'center' }}>G{i + 1}</div>
                  <input type="number" min="0" placeholder="Us" value={s.myScore}
                    onChange={e => updateSet(i, 'myScore', e.target.value)}
                    style={{ textAlign: 'center', fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800 }} />
                  <div style={{ color: 'var(--text-muted)', fontSize: 16, fontWeight: 700 }}>–</div>
                  <input type="number" min="0" placeholder="Them" value={s.theirScore}
                    onChange={e => updateSet(i, 'theirScore', e.target.value)}
                    style={{ textAlign: 'center', fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800 }} />
                  {sets.length > 1
                    ? <button onClick={() => removeSet(i)} style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', fontSize: 18, padding: 0 }}>×</button>
                    : <div />}
                </div>
              ))}
            </div>
            <button onClick={addSet} style={{ marginTop: 8, width: '100%', background: 'none', border: '1px dashed var(--border)', borderRadius: 10, padding: '8px', color: 'var(--accent)', fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 13, cursor: 'pointer', letterSpacing: '0.04em' }}>
              + ADD GAME
            </button>
          </div>
        </>
      ) : (
        <>
          {/* Option Training Drills */}
          <div>
            <div className="label-caps" style={{ marginBottom: 8 }}>DRILLS</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {drills.map((d, i) => (
                <div key={i} style={{ background: 'var(--surface)', borderRadius: 12, padding: '10px 12px', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: 12, fontWeight: 800, color: 'var(--text-muted)', minWidth: 24 }}>#{i + 1}</div>
                    <div style={{ flex: 1, position: 'relative' }}>
                      <input
                        type="text" placeholder="Drill name…" value={d.name}
                        onChange={e => updateDrill(i, 'name', e.target.value)}
                        list={`drill-list-${i}`}
                        style={{ width: '100%' }}
                      />
                      <datalist id={`drill-list-${i}`}>
                        {OPTION_DRILLS.map(opt => <option key={opt} value={opt} />)}
                      </datalist>
                    </div>
                    <input
                      type="number" min="0" placeholder="Reps" value={d.reps}
                      onChange={e => updateDrill(i, 'reps', e.target.value)}
                      style={{ width: 72, textAlign: 'center', fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 16 }}
                    />
                    {drills.length > 1 && (
                      <button onClick={() => removeDrill(i)} style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', fontSize: 18, padding: 0, flexShrink: 0 }}>×</button>
                    )}
                  </div>
                  <input
                    type="text" placeholder="Notes for this drill (optional)" value={d.notes}
                    onChange={e => updateDrill(i, 'notes', e.target.value)}
                    style={{ fontSize: 12 }}
                  />
                </div>
              ))}
            </div>
            <button onClick={addDrill} style={{ marginTop: 8, width: '100%', background: 'none', border: '1px dashed var(--border)', borderRadius: 10, padding: '8px', color: 'var(--accent)', fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 13, cursor: 'pointer', letterSpacing: '0.04em' }}>
              + ADD DRILL
            </button>
          </div>

          {/* Intensity */}
          <div>
            <div className="label-caps" style={{ marginBottom: 8 }}>SESSION INTENSITY</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <input type="range" min="1" max="10" value={intensity} onChange={e => handleIntensity(Number(e.target.value))} style={{ flex: 1 }} />
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 800, color: 'var(--accent)', minWidth: 40, textAlign: 'center' }}>{intensity}</div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: 11, marginTop: 2 }}>
              <span>Easy</span><span>Hard</span>
            </div>
          </div>
        </>
      )}

      {/* Notes */}
      <div>
        <div className="label-caps" style={{ marginBottom: 6 }}>NOTES</div>
        <textarea rows={2} placeholder="How did it go?" value={notes} onChange={e => handleNotes(e.target.value)} />
      </div>

      <button className="btn-primary" onClick={handleFinish}>FINISH SESSION</button>
    </div>
  )
}

// ── Other sports logger ───────────────────────────────────────────────────────
function CardioLogger({ sport, onFinish, settings }) {
  const [score, setScore] = useState('')
  const [opponent, setOpponent] = useState('')
  const [intensity, setIntensity] = useState(5)
  const [notes, setNotes] = useState('')

  return (
    <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>
      {['tennis','ping-pong'].includes(sport) && (
        <>
          <div>
            <div className="label-caps" style={{ marginBottom: 6 }}>OPPONENT</div>
            <input type="text" placeholder="Opponent name" value={opponent} onChange={e => setOpponent(e.target.value)} />
          </div>
          <div>
            <div className="label-caps" style={{ marginBottom: 6 }}>SCORE</div>
            <input type="text" placeholder="e.g. 6-4, 7-5" value={score} onChange={e => setScore(e.target.value)} />
          </div>
        </>
      )}
      {sport === 'other' && (
        <div>
          <div className="label-caps" style={{ marginBottom: 6 }}>INTENSITY (1–10)</div>
          <input type="range" min="1" max="10" value={intensity} onChange={e => setIntensity(Number(e.target.value))} />
          <div style={{ textAlign: 'center', fontFamily: 'var(--font-display)', fontSize: 32, fontWeight: 800 }}>{intensity}</div>
        </div>
      )}
      <div>
        <div className="label-caps" style={{ marginBottom: 6 }}>NOTES</div>
        <textarea rows={3} placeholder="How did it go?" value={notes} onChange={e => setNotes(e.target.value)} />
      </div>
      <button className="btn-primary" onClick={() => onFinish({ score, opponent, intensity, notes })}>
        FINISH SESSION
      </button>
    </div>
  )
}

// ── Finish sheet ──────────────────────────────────────────────────────────────
const BOOKMARK_API_WT = 'https://personal-bookmark.vercel.app'
async function fetchFinishWeight() {
  try {
    const end = new Date().toISOString().slice(0, 10)
    const start = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    const res = await fetch(`${BOOKMARK_API_WT}/api/daily-entries/range?start_date=${start}&end_date=${end}`)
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

function FinishSheet({ session, elapsed, settings = {}, onConfirm, onCancel, onDiscard }) {
  const [saving, setSaving] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [newPRs, setNewPRs] = useState([])
  const volume = (session.exercises || []).reduce((acc, ex) =>
    acc + (ex.sets || []).reduce((a, s) => a + (s.weight || 0) * (s.reps || 0), 0), 0)
  const finishDurations = calcExerciseDurations(session.exercises, Date.now())

  // Weight for calorie calculation: settings may not have latestWeightKg, so fetch it
  const [wKg, setWKg] = useState(() => {
    const fromSettings = settings.unit === 'kg' ? settings.bodyWeight : settings.bodyWeight ? settings.bodyWeight / 2.205 : null
    return fromSettings || null
  })
  useEffect(() => {
    fetchFinishWeight().then(w => { if (w) setWKg(w) }).catch(() => {})
  }, [])

  useEffect(() => {
    FitnessDB.previewSessionPRs({ ...session, date: new Date().toISOString() })
      .then(setNewPRs)
      .catch(() => setNewPRs([]))
  }, [session])

  const calorieGoal = settings.calorieGoal || 'maintain'
  const durationSecs = elapsed || 0
  const burn = FitnessDB.calcSessionBurn({ ...session, duration: durationSecs }, wKg, calorieGoal)

  return (
    <BottomSheet>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800, textTransform: 'uppercase', marginBottom: 20 }}>
          Workout Complete 💪
        </div>
        <div style={{ display: 'flex', gap: 12, marginBottom: burn ? 12 : 20 }}>
          <StatCard label="TIME" value={fmtTime(elapsed)} />
          <StatCard label="VOLUME" value={Math.round(volume).toLocaleString()} unit="lbs" />
          <StatCard label="EXERCISES" value={(session.exercises||[]).length} />
        </div>
        {burn && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20,
            padding: '10px 14px', borderRadius: 12,
            background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)',
          }}>
            <span style={{ fontSize: 20 }}>🔥</span>
            <div>
              <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 18, color: '#ef4444' }}>~~{burn} kcal</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                {calorieGoal === 'cut' || calorieGoal === 'aggressive_cut'
                  ? 'Intentionally underestimated for your cut goal'
                  : calorieGoal === 'bulk'
                  ? 'Intentionally overestimated for your bulk goal'
                  : 'Conservative estimate · actual may vary'}
                {' · '}Calorie values are estimates based on MET formulas and body weight. Individual results vary.
              </div>
            </div>
          </div>
        )}

        {newPRs.length > 0 && (
          <div style={{ marginBottom: 20 }}>
            <div className="label-caps" style={{ marginBottom: 8 }}>NEW PRs</div>
            {newPRs.map(name => (
              <div key={name} className="pr-flash badge-amber" style={{ display: 'block', marginBottom: 6, padding: '8px 12px' }}>
                🏆 {name}
              </div>
            ))}
          </div>
        )}
        {/* Per-exercise durations (only shown when timestamp data exists) */}
        {(session.exercises || []).some(ex => finishDurations[ex.id] > 0) && (
          <div style={{ marginBottom: 20 }}>
            <div className="label-caps" style={{ marginBottom: 8 }}>TIME PER EXERCISE</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {(session.exercises || []).map(ex => {
                const mins = finishDurations[ex.id]
                if (!mins || mins <= 0) return null
                return (
                  <div key={ex.id} style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '5px 10px', background: 'var(--surface-2)', borderRadius: 8,
                  }}>
                    <span style={{ fontSize: 13, color: 'var(--text)' }}>
                      {ex.name}{ex.label ? ` · ${ex.label}` : ''}
                    </span>
                    <span style={{ fontFamily: 'var(--font-display)', fontSize: 13, fontWeight: 700, color: 'var(--text-muted)' }}>
                      ⏱ {mins}m
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        )}
        {confirmDiscard ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{
              textAlign: 'center', fontFamily: 'var(--font-display)', fontSize: 14,
              fontWeight: 800, color: 'var(--danger)', letterSpacing: '0.04em',
            }}>
              Are you sure you want to delete this workout?
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                className="btn-secondary"
                style={{ flex: 1 }}
                onClick={() => setConfirmDiscard(false)}
              >
                CANCEL
              </button>
              <button
                onClick={onDiscard}
                style={{
                  flex: 2, padding: '12px', background: 'var(--danger)',
                  color: '#fff', border: 'none', borderRadius: 12,
                  fontFamily: 'var(--font-display)', fontWeight: 800,
                  fontSize: 14, cursor: 'pointer', letterSpacing: '0.05em',
                }}
              >
                🗑️ DELETE
              </button>
            </div>
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn-secondary" style={{ flex: 1 }} onClick={onCancel} disabled={saving}>Cancel</button>
              <button className="btn-primary" style={{ flex: 2, opacity: saving ? 0.7 : 1 }}
                disabled={saving}
                onClick={async () => {
                  setSaving(true)
                  try { await onConfirm({ weightKg: wKg, calorieGoal }) }
                  finally { setSaving(false) }
                }}>
                {saving ? 'SAVING…' : 'SAVE'}
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 8 }}>
              <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>Don't want to save this workout?</span>
              <button
                onClick={() => setConfirmDiscard(true)}
                style={{
                  background: 'none', border: 'none', color: 'var(--danger)',
                  fontFamily: 'var(--font-display)', fontWeight: 800,
                  fontSize: 12, cursor: 'pointer', padding: '2px 6px',
                  textDecoration: 'underline', letterSpacing: '0.04em',
                }}
              >
                DELETE
              </button>
            </div>
          </>
        )}
    </BottomSheet>
  )
}

function StatCard({ label, value, unit }) {
  return (
    <div className="card-2" style={{ flex: 1, textAlign: 'center' }}>
      <div className="label-caps" style={{ fontSize: 10 }}>{label}</div>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800 }}>{value}</div>
      {unit && <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>{unit}</div>}
    </div>
  )
}

// ── Save workout as Quick Start template ─────────────────────────────────────
function SaveAsTemplateSheet({ session, onSave, onClose }) {
  const [name, setName] = useState(session.name || '')
  const [showIconPicker, setShowIconPicker] = useState(false)
  const autoIcons = getSessionIcons(session)
  const [icons, setIcons] = useState(autoIcons)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // Build a grouped preview of exercises
  const seen = new Set()
  const groups = []
  for (const ex of session.exercises) {
    if (seen.has(ex.id)) continue
    seen.add(ex.id)
    if (ex.supersetId) {
      const group = session.exercises.filter(e => e.supersetId === ex.supersetId)
      group.forEach(e => seen.add(e.id))
      groups.push({ type: 'superset', exercises: group })
    } else {
      groups.push({ type: 'single', exercise: ex })
    }
  }

  async function handleSave() {
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Enter a template name before saving.')
      return
    }

    setSaving(true)
    setError('')
    try {
      const template = {
        id: Date.now().toString(),
        name: trimmed,
        icons: icons.length > 0 ? icons : null,
        exercises: session.exercises.map(e => ({
          name: e.name,
          muscle: e.muscle,
          equipment: e.equipment,
          defaultMode: e.weightMode,
          supersetId: e.supersetId || null,
          label: e.label || '',
        })),
      }
      await FitnessDB.saveWorkoutTemplates([template])
      onSave(trimmed)
    } catch (err) {
      setError(err?.message || 'Could not save this template right now.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <BottomSheet onClose={onClose}>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, textTransform: 'uppercase', marginBottom: 16 }}>
          📋 Save as Template
        </div>

        {/* Name input */}
        <div style={{ marginBottom: 16 }}>
          <div className="label-caps" style={{ marginBottom: 6 }}>TEMPLATE NAME</div>
          <input
            value={name}
            onChange={e => { setName(e.target.value); if (error) setError('') }}
            placeholder='e.g. Pull Back and Arms'
            autoFocus
            onKeyDown={e => e.key === 'Enter' && handleSave()}
            style={{ width: '100%', boxSizing: 'border-box' }}
          />
          {error && (
            <div style={{ color: 'var(--danger)', fontSize: 12, marginTop: 6 }}>
              {error}
            </div>
          )}
        </div>

        {/* Icons row */}
        <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
          <MuscleIconRow icons={icons} size={36} />
          <button
            onClick={() => setShowIconPicker(true)}
            style={{
              background: 'var(--surface-2)', border: '1px solid var(--border)',
              borderRadius: 10, padding: '6px 12px', fontSize: 12,
              fontFamily: 'var(--font-display)', fontWeight: 700,
              color: 'var(--text-secondary)', cursor: 'pointer',
              textTransform: 'uppercase', letterSpacing: '0.04em',
            }}
          >🏷️ {icons.length > 0 ? 'Edit Icons' : 'Add Icons'}</button>
        </div>

        {/* Exercise preview */}
        <div className="label-caps" style={{ marginBottom: 8 }}>EXERCISES ({session.exercises.length})</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 20, maxHeight: 220, overflowY: 'auto' }}>
          {groups.map((g, i) => {
            if (g.type === 'superset') {
              return (
                <div key={i} style={{
                  border: '1px solid rgba(251,191,36,0.4)', borderRadius: 10,
                  padding: '8px 12px', background: 'rgba(251,191,36,0.06)',
                }}>
                  <div style={{ fontSize: 10, fontFamily: 'var(--font-display)', fontWeight: 800, color: 'var(--accent)', letterSpacing: '0.06em', marginBottom: 4 }}>
                    ⚡ SUPERSET
                  </div>
                  {g.exercises.map((e, j) => (
                    <div key={e.id} style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
                      <span style={{ color: 'var(--accent)', fontWeight: 700, marginRight: 4 }}>{String.fromCharCode(65 + j)}</span>
                      {e.name}
                    </div>
                  ))}
                </div>
              )
            }
            return (
              <div key={i} style={{
                padding: '8px 12px', background: 'var(--surface-2)', borderRadius: 10,
                color: 'var(--text)', fontSize: 13,
              }}>
                {g.exercise.name}
                <span style={{ color: 'var(--text-muted)', fontSize: 11, marginLeft: 8 }}>{g.exercise.muscle}</span>
              </div>
            )
          })}
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn-secondary" style={{ flex: 1 }} onClick={onClose} disabled={saving}>CANCEL</button>
          <button className="btn-primary" style={{ flex: 2, opacity: saving ? 0.7 : 1 }} onClick={handleSave} disabled={saving}>
            {saving ? 'SAVING…' : 'SAVE TEMPLATE'}
          </button>
        </div>
      {showIconPicker && (
        <IconPickerSheet
          currentIcons={icons}
          onSave={setIcons}
          onClose={() => setShowIconPicker(false)}
        />
      )}
    </BottomSheet>
  )
}

// ── Main WorkoutTab ───────────────────────────────────────────────────────────
export default function WorkoutTab({ workout, settings, setTab, resumedSession }) {
  const { session, startTime, startWorkout, addExercise, addExerciseAndLink, removeExercise, addSet, removeSet, addDrop, removeDrop, setWeightMode, updateExerciseLabel, linkSuperset, unlinkSuperset, finishWorkout, cancelWorkout, patchSession } = workout
  const [showSearch, setShowSearch] = useState(false)
  const [showFinish, setShowFinish] = useState(false)
  const [showSaveTemplate, setShowSaveTemplate] = useState(false)
  const [supersetSourceId, setSupersetSourceId] = useState(null)
  const elapsed = useElapsed(startTime)
  const allExercisesForPicker = useMemo(() => {
    try {
      const custom = JSON.parse(localStorage.getItem('custom_exercises') || '[]')
      return [...DEFAULT_EXERCISES, ...custom]
    } catch { return DEFAULT_EXERCISES }
  }, [])
  const cardRefs = useRef({})

  // On resume: scroll to the last exercise that has sets logged, or the last exercise
  useEffect(() => {
    if (!resumedSession || !session?.exercises?.length) return
    const exercises = session.exercises
    // Find the last exercise with at least one set logged
    let targetId = null
    for (let i = exercises.length - 1; i >= 0; i--) {
      if ((exercises[i].sets || []).length > 0) {
        targetId = exercises[i].id
        break
      }
    }
    // Fall back to the very last exercise
    if (!targetId) targetId = exercises[exercises.length - 1].id

    // Slight delay to let the DOM paint first
    const timer = setTimeout(() => {
      const el = cardRefs.current[targetId]
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 150)
    return () => clearTimeout(timer)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps — intentionally runs once on mount

  if (!session) return <StartScreen onStart={startWorkout} onStartTemplate={(t) => startWorkout('gym', t.exercises, t.name || '')} />

  const isGym = session.sport === 'gym'

  // Build render list: group superset exercises together, keep standalone order
  function buildRenderList(exercises) {
    const seen = new Set()
    const list = []
    for (const ex of exercises) {
      if (seen.has(ex.id)) continue
      seen.add(ex.id)
      if (ex.supersetId) {
        const group = exercises.filter(e => e.supersetId === ex.supersetId)
        group.forEach(e => seen.add(e.id))
        list.push({ type: 'superset', id: ex.supersetId, exercises: group })
      } else {
        list.push({ type: 'single', id: ex.id, exercise: ex })
      }
    }
    return list
  }

  const renderList = buildRenderList(session.exercises)
  // Compute live per-exercise durations (updates when sets are logged via re-render)
  const liveDurations = calcExerciseDurations(session.exercises, Date.now())

  const sharedProps = {
    settings,
    workoutId: session.id,
    onAddSet: addSet,
    onRemoveSet: removeSet,
    onAddDrop: addDrop,
    onRemoveDrop: removeDrop,
    onRemoveExercise: removeExercise,
    onModeChange: setWeightMode,
    onLabelChange: updateExerciseLabel,
  }

  return (
    <div>
      {/* Top bar */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '16px', borderBottom: '1px solid var(--border)',
        position: 'sticky', top: 0, background: 'var(--bg)', zIndex: 10,
      }}>
        <div>
          <div className="label-caps">{session.sport.toUpperCase()}</div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800 }}>{fmtTime(elapsed)}</div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {isGym && session.exercises.length > 0 && (
            <button
              onClick={() => setShowSaveTemplate(true)}
              style={{
                background: 'var(--surface-2)', color: 'var(--text-secondary)',
                border: '1px solid var(--border)', borderRadius: 10,
                padding: '8px 12px', fontSize: 12,
                fontFamily: 'var(--font-display)', fontWeight: 700,
                cursor: 'pointer', textTransform: 'uppercase', letterSpacing: '0.04em',
                whiteSpace: 'nowrap',
              }}
              aria-label="Save workout as template"
            >
              📋
            </button>
          )}
          <button className="btn-primary" style={{ width: 'auto', padding: '10px 20px', fontSize: 15 }}
            onClick={() => setShowFinish(true)}>
            FINISH
          </button>
        </div>
      </div>

      <div style={{ padding: '12px 16px' }}>
        {isGym && (
          <>
            {renderList.map(item => {
              // For superset items, the ref target id is the supersetId group key;
              // we attach to the last exercise in the superset for scroll targeting
              const refId = item.type === 'superset'
                ? item.exercises[item.exercises.length - 1].id
                : item.id

              if (item.type === 'superset') {
                return (
                  <div key={item.id} ref={el => { cardRefs.current[refId] = el }}>
                    <SupersetLogger
                      exercises={item.exercises}
                      onUnlinkSuperset={unlinkSuperset}
                      liveDurations={liveDurations}
                      {...sharedProps}
                    />
                  </div>
                )
              }
              return (
                <div
                  key={item.id}
                  ref={el => { cardRefs.current[refId] = el }}
                  className="card"
                  style={{ marginBottom: 12 }}
                >
                  <ExerciseLogger
                    ex={item.exercise}
                    onAddToSuperset={id => setSupersetSourceId(id)}
                    onAddDrop={addDrop}
                    onRemoveDrop={removeDrop}
                    exDuration={liveDurations[item.exercise.id] ?? null}
                    {...sharedProps}
                  />
                </div>
              )
            })}
            <button className="btn-secondary" style={{ width: '100%', marginTop: 4 }}
              onClick={() => setShowSearch(true)}>
              + ADD EXERCISE
            </button>
          </>
        )}
        {!isGym && (session.sport === 'running' || session.sport === 'walking') && (
          <RunningLogger
            sport={session.sport}
            settings={settings}
            onFinish={async extra => { await finishWorkout(extra); setTab('history') }}
          />
        )}
        {!isGym && session.sport === 'volleyball' && (
          <VolleyballLogger
            session={session}
            onPatch={patchSession}
            onFinish={async extra => { await finishWorkout(extra); setTab('history') }}
          />
        )}
        {!isGym && session.sport !== 'running' && session.sport !== 'walking' && session.sport !== 'volleyball' && (
          <CardioLogger
            sport={session.sport}
            settings={settings}
            onFinish={async extra => { await finishWorkout(extra); setTab('history') }}
          />
        )}
      </div>

      {showSearch && (
        <ExerciseSearchSheet onAdd={addExercise} onClose={() => setShowSearch(false)} />
      )}
      {supersetSourceId && (
        <SupersetPickerSheet
          sourceExId={supersetSourceId}
          exercises={session.exercises}
          allExercises={allExercisesForPicker}
          onPick={targetId => { linkSuperset(supersetSourceId, targetId); setSupersetSourceId(null) }}
          onPickNew={exerciseDef => { addExerciseAndLink(exerciseDef, supersetSourceId); setSupersetSourceId(null) }}
          onClose={() => setSupersetSourceId(null)}
        />
      )}
      {showFinish && (
        <FinishSheet
          session={session}
          elapsed={elapsed}
          settings={settings}
          onConfirm={async (extra) => { await finishWorkout(extra); setShowFinish(false); setTab('home') }}
          onCancel={() => setShowFinish(false)}
          onDiscard={() => { cancelWorkout(); setShowFinish(false); setTab('home') }}
        />
      )}
      {showSaveTemplate && (
        <SaveAsTemplateSheet
          session={session}
          onSave={templateName => {
            setShowSaveTemplate(false)
            // Brief confirmation — surface-level toast via alert is fine here
            alert(`✅ "${templateName}" saved to Quick Start!`)
          }}
          onClose={() => setShowSaveTemplate(false)}
        />
      )}
    </div>
  )
}
