import { useState, useCallback, useRef } from 'react'
import FitnessDB from '../db/FitnessDB'
import { clearWorkoutDrafts } from '../utils/draftCache'

const SESSION_KEY = 'active_workout_session'
const START_KEY   = 'active_workout_start'

// Local ISO string (YYYY-MM-DDTHH:mm:ss) — no UTC shift, stays in user's timezone
function localISOString() {
  const d = new Date()
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function newSession(sport = 'gym') {
  return {
    id: Date.now().toString(),
    date: localISOString(),
    sport,
    exercises: [],
    duration: 0,
    completed: false,
    notes: '',
  }
}

function makeExercise(exercise) {
  const src = typeof exercise === 'string' ? { name: exercise } : exercise
  return {
    id: Date.now().toString() + Math.random(),
    name: src.name,
    muscle: src.muscle || '',
    equipment: src.equipment || '',
    sets: [],
    weightMode: src.defaultMode || 'direct',
    supersetId: src.supersetId || null,   // preserved so startWorkout can remap it
    label: src.label || '',
    notes: '',
  }
}

function persistSession(session, startTime) {
  try {
    if (session) {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session))
      localStorage.setItem(START_KEY, String(startTime))
    } else {
      localStorage.removeItem(SESSION_KEY)
      localStorage.removeItem(START_KEY)
    }
  } catch {}
}

function loadSaved() {
  try {
    const raw      = localStorage.getItem(SESSION_KEY)
    const startRaw = localStorage.getItem(START_KEY)
    if (raw) {
      return {
        session:   JSON.parse(raw),
        startTime: startRaw ? Number(startRaw) : Date.now(),
      }
    }
  } catch {}
  return { session: null, startTime: null }
}

export function useWorkout() {
  const saved = loadSaved()
  const [session,   setSessionRaw] = useState(saved.session)
  const [startTime, setStartTime]  = useState(saved.startTime)

  // Keep a ref so callbacks always see the latest startTime without re-creating
  const startTimeRef = useRef(saved.startTime)
  function updateStartTime(t) {
    startTimeRef.current = t
    setStartTime(t)
  }

  // Update session state AND immediately write to localStorage
  function updateSession(updater) {
    setSessionRaw(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      persistSession(next, startTimeRef.current)
      return next
    })
  }

  const startWorkout = useCallback((sport = 'gym', templateExercises = [], templateName = '') => {
    const s = newSession(sport)
    if (templateName) s.name = templateName
    if (templateExercises.length) {
      const exerciseObjs = templateExercises.map(ex => makeExercise(ex))
      // Re-map supersetIds so they're fresh unique IDs for this session
      const supersetMap = {}
      s.exercises = exerciseObjs.map(ex => {
        if (!ex.supersetId) return ex
        if (!supersetMap[ex.supersetId])
          supersetMap[ex.supersetId] = Date.now().toString() + Math.random()
        return { ...ex, supersetId: supersetMap[ex.supersetId] }
      })
    }
    const now = Date.now()
    updateStartTime(now)
    persistSession(s, now)
    setSessionRaw(s)
  }, [])

  const addExercise = useCallback((exercise) => {
    updateSession(prev => ({
      ...prev,
      exercises: [...prev.exercises, makeExercise(exercise)],
    }))
  }, [])

  // Adds a new exercise and immediately links it as a superset with an existing exercise.
  // Atomic so the two operations appear in the same state update.
  const addExerciseAndLink = useCallback((exercise, existingExId) => {
    updateSession(prev => {
      const existing = prev.exercises.find(e => e.id === existingExId)
      if (!existing) return prev
      const supersetId = existing.supersetId || Date.now().toString()
      const newEx = { ...makeExercise(exercise), supersetId }
      return {
        ...prev,
        exercises: [
          ...prev.exercises.map(e => e.id === existingExId ? { ...e, supersetId } : e),
          newEx,
        ],
      }
    })
  }, [])

  const removeExercise = useCallback((exId) => {
    updateSession(prev => {
      const target = prev.exercises.find(e => e.id === exId)
      let exercises = prev.exercises.filter(e => e.id !== exId)
      if (target?.supersetId) {
        const partners = exercises.filter(e => e.supersetId === target.supersetId)
        if (partners.length === 1) {
          exercises = exercises.map(e =>
            e.supersetId === target.supersetId ? { ...e, supersetId: null } : e
          )
        }
      }
      return { ...prev, exercises }
    })
  }, [])

  const addSet = useCallback((exId, set) => {
    const now = Date.now()
    updateSession(prev => ({
      ...prev,
      exercises: prev.exercises.map(e =>
        e.id === exId
          ? { ...e, sets: [...e.sets, { id: now.toString(), loggedAt: now, ...set }] }
          : e
      ),
    }))
  }, [])

  const removeSet = useCallback((exId, setId) => {
    updateSession(prev => ({
      ...prev,
      exercises: prev.exercises.map(e =>
        e.id === exId
          ? { ...e, sets: e.sets.filter(s => s.id !== setId) }
          : e
      ),
    }))
  }, [])

  const addDrop = useCallback((exId, setId, drop) => {
    updateSession(prev => ({
      ...prev,
      exercises: prev.exercises.map(e =>
        e.id !== exId ? e : {
          ...e,
          sets: e.sets.map(s =>
            s.id !== setId ? s : {
              ...s,
              drops: [...(s.drops || []), drop],
            }
          ),
        }
      ),
    }))
  }, [])

  const removeDrop = useCallback((exId, setId, dropIndex) => {
    updateSession(prev => ({
      ...prev,
      exercises: prev.exercises.map(e =>
        e.id !== exId ? e : {
          ...e,
          sets: e.sets.map(s =>
            s.id !== setId ? s : {
              ...s,
              drops: (s.drops || []).filter((_, i) => i !== dropIndex),
            }
          ),
        }
      ),
    }))
  }, [])

  const updateExerciseLabel = useCallback((exId, label) => {
    updateSession(prev => ({
      ...prev,
      exercises: prev.exercises.map(e =>
        e.id === exId ? { ...e, label } : e
      ),
    }))
  }, [])

  const setWeightMode = useCallback((exId, mode) => {
    updateSession(prev => ({
      ...prev,
      exercises: prev.exercises.map(e =>
        e.id === exId ? { ...e, weightMode: mode } : e
      ),
    }))
  }, [])

  const linkSuperset = useCallback((exIdA, exIdB) => {
    updateSession(prev => {
      const a = prev.exercises.find(e => e.id === exIdA)
      const b = prev.exercises.find(e => e.id === exIdB)
      if (!a || !b) return prev
      const supersetId = a.supersetId || b.supersetId || Date.now().toString()
      return {
        ...prev,
        exercises: prev.exercises.map(e =>
          e.id === exIdA || e.id === exIdB ? { ...e, supersetId } : e
        ),
      }
    })
  }, [])

  const unlinkSuperset = useCallback((exId) => {
    updateSession(prev => {
      const target = prev.exercises.find(e => e.id === exId)
      if (!target?.supersetId) return prev
      let exercises = prev.exercises.map(e =>
        e.id === exId ? { ...e, supersetId: null } : e
      )
      const remaining = exercises.filter(e => e.supersetId === target.supersetId)
      if (remaining.length === 1) {
        exercises = exercises.map(e =>
          e.supersetId === target.supersetId ? { ...e, supersetId: null } : e
        )
      }
      return { ...prev, exercises }
    })
  }, [])

  const finishWorkout = useCallback(async (additionalFields = {}) => {
    if (!session) return null
    const duration = startTimeRef.current
      ? Math.round((Date.now() - startTimeRef.current) / 1000)
      : 0
    const completed = { ...session, ...additionalFields, duration, completed: true, endTime: Date.now() }

    // Compute calorie burn using the robust research-based formula.
    // weightKg comes from additionalFields (passed from FinishSheet which reads settings).
    const weightKg = additionalFields.weightKg || null
    if (weightKg) {
      const burned = FitnessDB.calcSessionBurn(completed, weightKg, additionalFields.calorieGoal || 'maintain')
      if (burned != null) completed.caloriesBurned = burned
    }

    try {
      await FitnessDB.saveWorkout(completed)
    } catch (err) {
      console.error('saveWorkout failed:', err)
      // Still clear the live session so the user isn't stuck
    }
    clearWorkoutDrafts(session.id)
    persistSession(null, null)
    updateStartTime(null)
    setSessionRaw(null)
    return completed
  }, [session])

  const cancelWorkout = useCallback(() => {
    if (session?.id) clearWorkoutDrafts(session.id)
    persistSession(null, null)
    updateStartTime(null)
    setSessionRaw(null)
  }, [session])

  // Merge arbitrary fields into the session and persist immediately.
  // Used by sport-specific loggers (e.g. VolleyballLogger) to save their
  // in-progress state so it survives app restarts.
  const patchSession = useCallback((fields) => {
    updateSession(prev => ({ ...prev, ...fields }))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return {
    session,
    startTime,
    startWorkout,
    addExercise,
    addExerciseAndLink,
    removeExercise,
    addSet,
    removeSet,
    addDrop,
    removeDrop,
    setWeightMode,
    updateExerciseLabel,
    linkSuperset,
    unlinkSuperset,
    finishWorkout,
    cancelWorkout,
    patchSession,
  }
}
