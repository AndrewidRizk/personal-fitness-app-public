// FitnessDB — Supabase-backed data layer (multi-user)
// All reads/writes are automatically scoped to the logged-in user via RLS.
import { supabase } from '../lib/supabase'
import { openDB } from 'idb'
import { DEFAULT_EXERCISES } from './exercises'

// ── Date helpers ──────────────────────────────────────────────────────────────
function toLocalDateKey(dateVal) {
  const d = new Date(dateVal)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
function todayKey() { return toLocalDateKey(new Date()) }

// ── Auth helper ───────────────────────────────────────────────────────────────
async function requireUser() {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')
  return user
}

// ── Sessions ──────────────────────────────────────────────────────────────────
async function getSessions() {
  const { data, error } = await supabase
    .from('sessions')
    .select('*')
    .order('date', { ascending: false })
  if (error) throw error
  return (data || []).map(deserializeSession)
}

async function saveWorkout(session) {
  const user = await requireUser()
  const row = serializeSession(session, user.id)
  const { error } = await supabase
    .from('sessions')
    .upsert(row, { onConflict: 'id' })
  if (error) throw error
  try { await updatePRs(session) } catch (err) { console.error('updatePRs failed (non-fatal):', err) }
}

async function deleteWorkout(id) {
  const { error } = await supabase
    .from('sessions')
    .delete()
    .eq('id', id)
  if (error) throw error
  try { await updatePRs() } catch (err) { console.error('updatePRs failed (non-fatal):', err) }
}

async function renameWorkout(id, name) {
  const { error } = await supabase
    .from('sessions')
    .update({ name })
    .eq('id', id)
  if (error) throw error
}

async function updateSessionDuration(id, duration) {
  const { error } = await supabase
    .from('sessions')
    .update({ duration })
    .eq('id', id)
  if (error) throw error
}

async function updateSessionDate(id, date) {
  const { error } = await supabase
    .from('sessions')
    .update({ date })
    .eq('id', id)
  if (error) throw error
}

async function updateSessionIcons(id, icons) {
  const { error } = await supabase
    .from('sessions')
    .update({ icons: icons && icons.length > 0 ? icons : null })
    .eq('id', id)
  if (error) throw error
}

async function updateTemplateIcons(id, icons) {
  const { error } = await supabase
    .from('templates')
    .update({ icons: icons && icons.length > 0 ? icons : null })
    .eq('id', id)
  if (error) throw error
}

function serializeSession(s, userId) {
  return {
    id:             s.id,
    user_id:        userId,
    sport:          s.sport || 'gym',
    name:           s.name || null,
    date:           s.date,
    duration:       s.duration || 0,
    completed:      s.completed ?? false,
    exercises:      s.exercises || [],
    notes:          s.notes || null,
    distance:       s.distance || null,
    distance_unit:  s.distanceUnit || null,
    pace:           s.pace || null,
    treadmill:      s.treadmill ?? false,
    ...(s.score != null ? { score: s.score } : {}),
    ...(s.opponent != null ? { opponent: s.opponent } : {}),
    ...(s.intensity != null ? { intensity: s.intensity } : {}),
    ...(s.caloriesBurned != null ? { calories_burned: Math.round(s.caloriesBurned) } : {}),
    ...(s.steps != null ? { steps: Math.round(s.steps) } : {}),
    ...(s.icons && s.icons.length > 0 ? { icons: s.icons } : {}),
  }
}

function deserializeSession(row) {
  return {
    id:             row.id,
    sport:          row.sport,
    name:           row.name || null,
    date:           row.date,
    duration:       row.duration,
    completed:      row.completed,
    exercises:      row.exercises || [],
    notes:          row.notes || null,
    distance:       row.distance,
    distanceUnit:   row.distance_unit,
    pace:           row.pace,
    treadmill:      row.treadmill,
    score:          row.score,
    opponent:       row.opponent,
    intensity:      row.intensity,
    caloriesBurned: row.calories_burned != null ? Number(row.calories_burned) : null,
    steps:          row.steps != null ? Number(row.steps) : null,
    icons:          row.icons || null,
  }
}

function getExerciseKey(exercise) {
  const name = exercise?.name?.trim() || ''
  const label = exercise?.label?.trim() || ''
  return label ? `${name} · ${label}` : name
}

function getExerciseDisplayName(exercise) {
  return getExerciseKey(exercise)
}

function derivePRMapFromSessions(sessions) {
  const prs = {}

  for (const session of sessions || []) {
    if (!session?.completed) continue

    for (const ex of session.exercises || []) {
      const key = getExerciseKey(ex)
      if (!key) continue

      for (const set of ex.sets || []) {
        if (!set.weight || !set.reps) continue
        const e1rm = set.weight * (1 + set.reps / 30)
        if (!prs[key] || e1rm > prs[key].e1rm) {
          prs[key] = {
            exerciseName: getExerciseDisplayName(ex),
            weight: set.weight,
            reps: set.reps,
            e1rm,
            date: session.date,
          }
        }
      }
    }
  }

  return prs
}

async function syncPRRows(prs) {
  const user = await requireUser()
  const rows = Object.values(prs).map(pr => ({
    user_id: user.id,
    exercise_name: pr.exerciseName,
    weight: pr.weight,
    reps: pr.reps,
    e1rm: pr.e1rm,
    date: pr.date,
  }))

  const { error: deleteError } = await supabase
    .from('prs')
    .delete()
    .neq('user_id', '__never__')
  if (deleteError) throw deleteError

  if (rows.length === 0) return

  const { error } = await supabase
    .from('prs')
    .upsert(rows, { onConflict: 'user_id,exercise_name' })
  if (error) throw error
}

function getSessionPRHighlightsFromMaps(session, previousPrs, nextPrs) {
  const keys = new Set((session?.exercises || []).map(ex => getExerciseKey(ex)).filter(Boolean))
  const highlights = []

  for (const key of keys) {
    const next = nextPrs[key]
    const prev = previousPrs[key]
    if (!next) continue
    if (!prev || next.e1rm > prev.e1rm) {
      highlights.push(next.exerciseName)
    }
  }

  return highlights
}

function getTrackedExercisesFromSessions(sessions) {
  const tracked = new Map()

  for (const session of sessions || []) {
    if (!session?.completed) continue
    for (const exercise of session.exercises || []) addExercise(exercise, 'history')
  }

  function addExercise(exercise, source = 'history') {
    const name = exercise?.name?.trim()
    if (!name) return
    const key = getExerciseKey(exercise)
    const existing = tracked.get(key)
    const next = {
      key,
      name,
      label: exercise?.label?.trim() || '',
      displayName: getExerciseDisplayName(exercise),
      muscle: exercise?.muscle?.trim() || '',
      source,
    }

    tracked.set(key, existing ? {
      ...existing,
      ...next,
      source: existing.source === 'history' ? existing.source : next.source,
      muscle: existing.muscle || next.muscle,
    } : next)
  }

  for (const exercise of DEFAULT_EXERCISES) addExercise(exercise, 'built-in')

  if (typeof window !== 'undefined') {
    try {
      const customExercises = JSON.parse(window.localStorage.getItem('custom_exercises') || '[]')
      for (const exercise of customExercises) addExercise(exercise, 'custom')
    } catch {}
  }

  return [...tracked.values()].sort((a, b) => a.displayName.localeCompare(b.displayName))
}

// ── PRs ───────────────────────────────────────────────────────────────────────
async function getPRs() {
  const sessions = await getSessions()
  return derivePRMapFromSessions(sessions)
}

async function updatePRs(session) {
  const sessions = await getSessions()
  const completedSessions = sessions.filter(item => item.completed)
  const previousSessions = session?.id
    ? completedSessions.filter(item => item.id !== session.id)
    : completedSessions
  const previousPrs = derivePRMapFromSessions(previousSessions)
  const nextPrs = derivePRMapFromSessions(completedSessions)

  await syncPRRows(nextPrs)

  if (!session) return []
  return getSessionPRHighlightsFromMaps(session, previousPrs, nextPrs)
}

// ── Settings ──────────────────────────────────────────────────────────────────
const SETTINGS_DEFAULTS = {
  unit:        'lbs',
  barWeight:   45,
  restTimer:   90,
  weeklyGoal:  4,
  calorieGoal: 'maintain',
  rapidApiKey: '',
  unsplashKey: '',
}

async function getSettings() {
  const { data, error } = await supabase
    .from('settings')
    .select('data')
    .maybeSingle()
  if (error) throw error
  return { ...SETTINGS_DEFAULTS, ...(data?.data || {}) }
}

async function saveSettings(s) {
  const user = await requireUser()
  const { error } = await supabase
    .from('settings')
    .upsert({ user_id: user.id, data: s }, { onConflict: 'user_id' })
  if (error) throw error
}

// ── Body stats ────────────────────────────────────────────────────────────────
async function getBodyStats() {
  const { data, error } = await supabase
    .from('body_stats')
    .select('*')
    .order('date', { ascending: false })
  if (error) throw error
  return data || []
}

async function addBodyStat(entry) {
  const user = await requireUser()
  const { error } = await supabase
    .from('body_stats')
    .upsert({
      id:      entry.id || Date.now().toString(),
      user_id: user.id,
      date:    entry.date,
      weight:  entry.weight ?? null,
      bodyfat: entry.bodyfat ?? null,
      notes:   entry.notes || null,
    }, { onConflict: 'id' })
  if (error) throw error
}

async function deleteBodyStat(id) {
  const { error } = await supabase
    .from('body_stats')
    .delete()
    .eq('id', id)
  if (error) throw error
}

// ── Calorie intake ────────────────────────────────────────────────────────────
async function getCalorieIntake(dateKey) {
  // dateKey: 'YYYY-MM-DD' — returns all entries for that day for the current user
  const { data, error } = await supabase
    .from('calorie_intake')
    .select('*')
    .eq('date', dateKey)
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data || []).map(r => ({
    id: r.id,
    date: r.date,
    mealType: r.meal_type,
    calories: r.calories,
    notes: r.notes || '',
    createdAt: r.created_at,
  }))
}

async function addCalorieIntake(entry) {
  const user = await requireUser()
  const { error } = await supabase
    .from('calorie_intake')
    .insert({
      id:        entry.id || Date.now().toString(),
      user_id:   user.id,
      date:      entry.date,
      meal_type: entry.mealType,
      calories:  entry.calories,
      notes:     entry.notes || null,
    })
  if (error) throw error
}

async function updateCalorieIntake(id, fields) {
  const update = {}
  if (fields.mealType  != null) update.meal_type = fields.mealType
  if (fields.calories  != null) update.calories  = fields.calories
  if (fields.notes     != null) update.notes     = fields.notes
  const { error } = await supabase
    .from('calorie_intake')
    .update(update)
    .eq('id', id)
  if (error) throw error
}

async function deleteCalorieIntake(id) {
  const { error } = await supabase
    .from('calorie_intake')
    .delete()
    .eq('id', id)
  if (error) throw error
}

// ── Templates ─────────────────────────────────────────────────────────────────
async function getWorkoutTemplates() {
  const { data, error } = await supabase
    .from('templates')
    .select('id,name,exercises,icons')
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data || []).map(r => ({ id: r.id, name: r.name, exercises: r.exercises || [], icons: r.icons || null }))
}

async function saveWorkoutTemplates(templates) {
  const user = await requireUser()
  const existingTemplates = await getWorkoutTemplates()
  const existingByName = new Map(
    existingTemplates.map(template => [template.name.trim().toLowerCase(), template]),
  )

  for (const t of templates) {
    const name = t.name?.trim() || ''
    if (!name) throw new Error('Enter a template name before saving.')

    const duplicate = existingByName.get(name.toLowerCase())
    if (duplicate && duplicate.id !== t.id) {
      throw new Error(`A template named "${name}" already exists.`)
    }

    const templateId = t.id || Date.now().toString()

    const { error } = await supabase
      .from('templates')
      .upsert({
        id:        templateId,
        user_id:   user.id,
        name,
        exercises: t.exercises || [],
        icons:     t.icons || null,
      }, { onConflict: 'id' })
    if (error) throw error

    existingByName.set(name.toLowerCase(), { id: templateId, name })
  }
}

async function deleteWorkoutTemplate(id) {
  const { error } = await supabase
    .from('templates')
    .delete()
    .eq('id', id)
  if (error) throw error
}

// ── Calorie burn (unchanged — pure computation, no I/O) ───────────────────────
const SPORT_MET_CARDIO = {
  running:     8.0,
  walking:     5.0,
  volleyball:  3.0,
  tennis:      5.0,
  'ping-pong': 3.0,
  cycling:     8.0,
  swimming:    6.0,
  hiit:        8.0,
  other:       3.5,
}

function isHeavySession(exercises) {
  const relevant = (exercises || []).filter(ex => (ex.sets || []).some(s => s.weight > 0))
  if (relevant.length === 0) return false
  let heavyCount = 0
  for (const ex of relevant) {
    const weights = (ex.sets || []).map(s => s.weight || 0).filter(w => w > 0)
    if (weights.length === 0) continue
    const maxW = Math.max(...weights)
    const avgW = weights.reduce((a, b) => a + b, 0) / weights.length
    if (avgW >= maxW * 0.75) heavyCount++
  }
  return heavyCount / relevant.length > 0.5
}

function calcVolumeLiftedKg(exercises) {
  let totalKg = 0
  for (const ex of exercises || []) {
    for (const set of ex.sets || []) {
      if (!set.weight || !set.reps) continue
      const w = set.unit === 'kg' ? set.weight : set.weight / 2.205
      totalKg += w * set.reps
    }
  }
  return totalKg
}

function calcBMR(profile) {
  const { weightKg, heightCm, age, sex } = profile
  if (!weightKg || !heightCm || !age) return null
  if (sex === 'female') {
    return 447.593 + (9.247 * weightKg) + (3.098 * heightCm) - (4.330 * age)
  }
  return 88.362 + (13.397 * weightKg) + (4.799 * heightCm) - (5.677 * age)
}

const ACTIVITY_FACTOR = {
  sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725,
}

async function getInferredActivityLevel() {
  const sessions = (await getSessions()).filter(s => s.completed)
  const today = todayKey()
  const cutoffDate = new Date()
  cutoffDate.setDate(cutoffDate.getDate() - 28)
  const cutoffKey = toLocalDateKey(cutoffDate)
  const allKeys = sessions.map(s => toLocalDateKey(s.date))
  const recentDays = new Set(allKeys.filter(k => k && k >= cutoffKey && k <= today))
  const daysPerWeek = recentDays.size / 4
  if (daysPerWeek < 1)   return 'sedentary'
  if (daysPerWeek < 3)   return 'light'
  if (daysPerWeek < 5)   return 'moderate'
  return 'active'
}

function calcTDEE(profile) {
  const bmr = calcBMR(profile)
  if (!bmr) return null
  const factor = ACTIVITY_FACTOR[profile.activityLevel || 'moderate'] || 1.55
  return Math.round(bmr * factor * 0.90)
}

const CALORIE_GOAL_BIAS = {
  cut:            0.70,
  aggressive_cut: 0.60,
  maintain:       0.80,
  bulk:           0.95,
}

function calcSessionBurn(session, weightKg, goal = 'maintain') {
  if (!weightKg || !session.duration) return null
  const sport = session.sport || 'gym'
  const hours = session.duration / 3600
  const bias = CALORIE_GOAL_BIAS[goal] ?? CALORIE_GOAL_BIAS.maintain
  let burn
  if (sport === 'gym') {
    const heavy = isHeavySession(session.exercises)
    const met = heavy ? 6.0 : 5.0
    const base = met * weightKg * hours
    const volumeKcal = calcVolumeLiftedKg(session.exercises) * 0.0025
    burn = (base + volumeKcal) * bias
  } else {
    const met = SPORT_MET_CARDIO[sport] || 3.5
    burn = met * weightKg * hours * bias
  }
  return Math.round(burn)
}

// ── Summary helpers ───────────────────────────────────────────────────────────
function calcVolume(session) {
  return (session.exercises || []).reduce((acc, ex) =>
    acc + (ex.sets || []).reduce((a, set) => a + (set.weight || 0) * (set.reps || 0), 0), 0)
}

async function getSummary(period = 'week') {
  const sessions = (await getSessions()).filter(s => s.completed)
  const now = new Date()
  let cutoff
  if (period === 'week') {
    const day = now.getDay()
    cutoff = new Date(now)
    cutoff.setDate(now.getDate() - day)
    cutoff.setHours(0, 0, 0, 0)
  } else if (period === 'month') {
    cutoff = new Date(now.getFullYear(), now.getMonth(), 1)
  } else {
    cutoff = new Date(now.getFullYear(), 0, 1)
  }
  const filtered = sessions.filter(s => new Date(s.date) >= cutoff)
  const totalVolume   = filtered.reduce((acc, s) => acc + calcVolume(s), 0)
  const totalDuration = filtered.reduce((acc, s) => acc + (s.duration || 0), 0)
  return {
    workouts: filtered.length,
    volume:   totalVolume,
    duration: totalDuration,
    days: [...new Set(filtered.map(s => toLocalDateKey(s.date)))],
  }
}

async function getStreak() {
  const sessions = (await getSessions()).filter(s => s.completed)
  if (!sessions.length) return 0
  const dates = [...new Set(sessions.map(s => toLocalDateKey(s.date)))].sort().reverse()
  let streak = 0
  const today = todayKey()
  let check = today
  for (const d of dates) {
    if (d === check) {
      streak++
      const [y, mo, dy] = check.split('-').map(Number)
      const prev = new Date(y, mo - 1, dy - 1)
      check = toLocalDateKey(prev)
    } else if (d < check) break
  }
  return streak
}

async function getExerciseHistory(exerciseKey) {
  const sessions = (await getSessions()).filter(s => s.completed)
  const result = []
  for (const s of sessions) {
    const matches = (s.exercises || []).filter(e => getExerciseKey(e) === exerciseKey)
    if (matches.length === 0) continue
    const allSets = matches.flatMap(ex => ex.sets || [])
    const maxWeight = Math.max(...allSets.map(set => set.weight || 0))
    const totalVol  = allSets.reduce((a, set) => a + (set.weight || 0) * (set.reps || 0), 0)
    const maxE1RM   = Math.max(...allSets.map(set => set.weight * (1 + set.reps / 30) || 0))
    result.push({ date: toLocalDateKey(s.date), maxWeight, totalVol, maxE1RM })
  }
  return result.reverse()
}

async function previewSessionPRs(session) {
  const completedSessions = (await getSessions()).filter(item => item.completed)
  const previousPrs = derivePRMapFromSessions(completedSessions)
  const previewPrs = derivePRMapFromSessions([
    ...completedSessions.filter(item => item.id !== session.id),
    { ...session, completed: true },
  ])
  return getSessionPRHighlightsFromMaps(session, previousPrs, previewPrs)
}

async function getTrackedExercises() {
  const sessions = await getSessions()
  return getTrackedExercisesFromSessions(sessions)
}

async function getLastExerciseSets(name, label) {
  const sessions = (await getSessions()).filter(s => s.completed)
  const sorted = [...sessions].sort((a, b) => new Date(b.date) - new Date(a.date))
  if (label) {
    for (const s of sorted) {
      const ex = (s.exercises || []).find(e => e.name === name && (e.label || '') === label)
      if (ex && (ex.sets || []).length > 0) {
        return [{ date: toLocalDateKey(s.date), sets: ex.sets, label: ex.label || '' }]
      }
    }
  }
  for (const s of sorted) {
    const matches = (s.exercises || []).filter(e => e.name === name && (e.sets || []).length > 0)
    if (matches.length > 0) {
      return matches.map(ex => ({
        date:  toLocalDateKey(s.date),
        sets:  ex.sets,
        label: ex.label || '',
      }))
    }
  }
  return null
}

async function getRunningStats() {
  const sessions = (await getSessions()).filter(s => s.completed && s.sport === 'running')
  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const thisMonth  = sessions.filter(s => new Date(s.date) >= monthStart)
  const totalDist  = thisMonth.reduce((a, s) => a + (s.distance || 0), 0)
  const avgPace    = thisMonth.length
    ? thisMonth.reduce((a, s) => a + (s.pace || 0), 0) / thisMonth.length
    : 0
  const longest = Math.max(0, ...sessions.map(s => s.distance || 0))
  const history = sessions.map(s => ({ date: toLocalDateKey(s.date), pace: s.pace || 0, distance: s.distance || 0 })).reverse()
  return { totalDist, avgPace, longest, history }
}

// ── Progress photos (Supabase Storage) ───────────────────────────────────────
async function getProgressPhotos() {
  const { data, error } = await supabase
    .from('progress_photos')
    .select('*')
    .order('date', { ascending: false })
  if (error) throw error
  // Attach signed URLs so UI can display the images
  return Promise.all((data || []).map(async row => {
    const { data: urlData } = await supabase.storage
      .from('progress-photos')
      .createSignedUrl(row.storage_path, 3600)
    return { ...row, dataUrl: urlData?.signedUrl || null }
  }))
}

async function addProgressPhoto(entry) {
  const user = await requireUser()
  // entry.dataUrl is a base64 / object-URL — convert to Blob for upload
  const blob = await fetch(entry.dataUrl).then(r => r.blob())
  const ext  = blob.type.split('/')[1] || 'jpg'
  const path = `${user.id}/${entry.id || Date.now()}.${ext}`

  const { error: uploadErr } = await supabase.storage
    .from('progress-photos')
    .upload(path, blob, { contentType: blob.type, upsert: true })
  if (uploadErr) throw uploadErr

  const { error: dbErr } = await supabase
    .from('progress_photos')
    .upsert({
      id:           entry.id || Date.now().toString(),
      user_id:      user.id,
      date:         entry.date || new Date().toISOString(),
      storage_path: path,
      notes:        entry.notes || null,
    }, { onConflict: 'id' })
  if (dbErr) throw dbErr
}

async function deleteProgressPhoto(id) {
  const { data: row } = await supabase
    .from('progress_photos')
    .select('storage_path')
    .eq('id', id)
    .single()

  if (row?.storage_path) {
    await supabase.storage.from('progress-photos').remove([row.storage_path])
  }
  const { error } = await supabase.from('progress_photos').delete().eq('id', id)
  if (error) throw error
}

// ── Exercise photos (still IndexedDB — not worth migrating to cloud) ──────────
const IDB_NAME      = 'fittrack'
const IDB_VERSION   = 2
const STORE_EX_PHOTOS = 'exercise_photos'
const STORE_PHOTOS    = 'progress_photos' // kept for migration reads

let _db = null
async function getIDB() {
  if (_db) return _db
  _db = await openDB(IDB_NAME, IDB_VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        const store = db.createObjectStore(STORE_PHOTOS, { keyPath: 'id' })
        store.createIndex('date', 'date')
      }
      if (oldVersion < 2) {
        if (!db.objectStoreNames.contains(STORE_PHOTOS)) {
          const store = db.createObjectStore(STORE_PHOTOS, { keyPath: 'id' })
          store.createIndex('date', 'date')
        }
        if (!db.objectStoreNames.contains(STORE_EX_PHOTOS)) {
          db.createObjectStore(STORE_EX_PHOTOS, { keyPath: 'name' })
        }
      }
    },
  })
  return _db
}

async function getExercisePhoto(name) {
  const db = await getIDB()
  return db.get(STORE_EX_PHOTOS, name)
}
async function setExercisePhoto(name, dataUrl) {
  const db = await getIDB()
  return db.put(STORE_EX_PHOTOS, { name, dataUrl, updatedAt: new Date().toISOString() })
}
async function deleteExercisePhoto(name) {
  const db = await getIDB()
  return db.delete(STORE_EX_PHOTOS, name)
}

// Read all local IndexedDB progress photos (used by migration script only)
async function getLocalProgressPhotos() {
  const db = await getIDB()
  return db.getAllFromIndex(STORE_PHOTOS, 'date').then(r => r.reverse())
}

// ── Weekly progress pic reminder (localStorage — UI prefs only) ────────────────
function lsGet(key, fallback = null) {
  try {
    const v = localStorage.getItem(key)
    return v !== null ? JSON.parse(v) : fallback
  } catch { return fallback }
}
function lsSet(key, value) {
  // eslint-disable-next-line no-empty
  try { localStorage.setItem(key, JSON.stringify(value)) } catch {}
}

function getLastProgressPhotoDate()       { return lsGet('ft_last_progress_photo_date', null) }
function setLastProgressPhotoDate(date)   { lsSet('ft_last_progress_photo_date', date) }
function needsWeeklyProgressPhoto() {
  const last = getLastProgressPhotoDate()
  if (!last) return true
  const daysSince = (Date.now() - new Date(last).getTime()) / (1000 * 60 * 60 * 24)
  return daysSince >= 7
}
function getWeeklyReminderEnabled()       { return lsGet('ft_weekly_reminder', false) }
function setWeeklyReminderEnabled(val)    { lsSet('ft_weekly_reminder', val) }

async function requestNotificationPermission() {
  if (!('Notification' in window)) return 'unsupported'
  if (Notification.permission === 'granted') return 'granted'
  return Notification.requestPermission()
}
function fireProgressPhotoNotification() {
  if (Notification.permission !== 'granted') return
  new Notification('FitTrack — Weekly Check-in 📸', {
    body: "Time for your weekly progress photo. Keep the streak going!",
    icon: '/icon.svg',
    badge: '/icon.svg',
  })
}

async function exportAll() {
  const [sessions, prs, settings, bodyStats] = await Promise.all([
    getSessions(), getPRs(), getSettings(), getBodyStats(),
  ])
  return { sessions, prs, settings, bodyStats, exportedAt: new Date().toISOString() }
}

// ── Admin-only: external weight API (only for admin user) ─────────────────────
const ADMIN_EMAIL = import.meta.env.VITE_ADMIN_EMAIL

async function getExternalWeight(startDate, endDate) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || user.email !== ADMIN_EMAIL) return null
  try {
    const url = `https://personal-bookmark.vercel.app/api/daily-entries/range?start=${startDate}&end=${endDate}`
    const res = await fetch(url)
    if (!res.ok) return null
    return res.json()
  } catch { return null }
}

const FitnessDB = {
  // Sessions
  getSessions,
  saveWorkout,
  deleteWorkout,
  renameWorkout,
  updateSessionDuration,
  updateSessionDate,
  updateSessionIcons,
  updateTemplateIcons,
  // PRs
  getPRs,
  updatePRs,
  // Settings
  getSettings,
  saveSettings,
  // Body stats
  getBodyStats,
  addBodyStat,
  deleteBodyStat,
  // Calorie intake
  getCalorieIntake,
  addCalorieIntake,
  updateCalorieIntake,
  deleteCalorieIntake,
  // Templates
  getWorkoutTemplates,
  saveWorkoutTemplates,
  deleteWorkoutTemplate,
  // Query helpers
  getLastExerciseSets,
  getSummary,
  calcVolume,
  calcVolumeLiftedKg,
  calcSessionBurn,
  calcTDEE,
  getInferredActivityLevel,
  getStreak,
  getExerciseHistory,
  getTrackedExercises,
  getExerciseKey,
  previewSessionPRs,
  getRunningStats,
  // Progress photos (Supabase Storage)
  getProgressPhotos,
  addProgressPhoto,
  deleteProgressPhoto,
  // Exercise photos (IndexedDB)
  getExercisePhoto,
  setExercisePhoto,
  deleteExercisePhoto,
  // Local IndexedDB photos (migration use only)
  getLocalProgressPhotos,
  // Notifications / reminders
  getLastProgressPhotoDate,
  setLastProgressPhotoDate,
  needsWeeklyProgressPhoto,
  getWeeklyReminderEnabled,
  setWeeklyReminderEnabled,
  requestNotificationPermission,
  fireProgressPhotoNotification,
  // Export
  exportAll,
  // Admin
  getExternalWeight,
  // Calorie intake
  getCalorieIntake,
  addCalorieIntake,
  updateCalorieIntake,
  deleteCalorieIntake,
}

if (typeof window !== 'undefined') window.FitnessDB = FitnessDB

export default FitnessDB
