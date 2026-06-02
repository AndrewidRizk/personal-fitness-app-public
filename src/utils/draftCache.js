const DRAFT_PREFIX = 'set_draft_'
const INDEX_KEY = 'set_draft_index'
const MAX_CACHED = 3

function indexKey(workoutId, exId) {
  return { workoutId, exId }
}

function storageKey(workoutId, exId) {
  return `${DRAFT_PREFIX}${workoutId}_${exId}`
}

function loadIndex() {
  try { return JSON.parse(localStorage.getItem(INDEX_KEY) || '[]') } catch { return [] }
}

function saveIndex(index) {
  try { localStorage.setItem(INDEX_KEY, JSON.stringify(index)) } catch {}
}

export function saveDraft(workoutId, exId, draft) {
  try {
    localStorage.setItem(storageKey(workoutId, exId), JSON.stringify(draft))

    let index = loadIndex()
    // Remove existing entry for this exercise if present
    index = index.filter(e => !(e.workoutId === workoutId && e.exId === exId))
    // Push to end (most recent)
    index.push(indexKey(workoutId, exId))
    // Evict oldest if over limit
    while (index.length > MAX_CACHED) {
      const evicted = index.shift()
      try { localStorage.removeItem(storageKey(evicted.workoutId, evicted.exId)) } catch {}
    }
    saveIndex(index)
  } catch {}
}

export function loadDraft(workoutId, exId) {
  try {
    const raw = localStorage.getItem(storageKey(workoutId, exId))
    return raw ? JSON.parse(raw) : null
  } catch { return null }
}

export function clearDraft(workoutId, exId) {
  try {
    localStorage.removeItem(storageKey(workoutId, exId))
    const index = loadIndex().filter(e => !(e.workoutId === workoutId && e.exId === exId))
    saveIndex(index)
  } catch {}
}

export function clearWorkoutDrafts(workoutId) {
  try {
    const index = loadIndex()
    const remaining = []
    for (const e of index) {
      if (e.workoutId === workoutId) {
        try { localStorage.removeItem(storageKey(e.workoutId, e.exId)) } catch {}
      } else {
        remaining.push(e)
      }
    }
    saveIndex(remaining)
  } catch {}
}
