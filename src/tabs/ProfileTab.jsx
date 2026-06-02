import { useState, useEffect } from 'react'
import FitnessDB from '../db/FitnessDB'
import { useAuth } from '../auth/useAuth'
import { supabase } from '../lib/supabase'
import ProfileHub from './profile/ProfileHub'
import BodyInfoPage from './profile/BodyInfoPage'
import GoalsPage from './profile/GoalsPage'
import WorkoutPrefsPage from './profile/WorkoutPrefsPage'
import SettingsPage from './profile/SettingsPage'
import AppearancePage from './profile/AppearancePage'

const ADMIN_EMAIL = import.meta.env.VITE_ADMIN_EMAIL
const BOOKMARK_API = 'https://personal-bookmark.vercel.app'

async function fetchLatestWeight() {
  const end = new Date().toISOString().slice(0, 10)
  const start = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const url = `${BOOKMARK_API}/api/daily-entries/range?start_date=${start}&end_date=${end}`
  const res = await fetch(url)
  if (!res.ok) return null
  const data = await res.json()
  const entriesObj = data.entries || data
  if (typeof entriesObj !== 'object' || Array.isArray(entriesObj)) return null
  const entries = Object.entries(entriesObj)
    .map(([dateKey, val]) => ({ dateKey, weight: parseFloat(val.weight) }))
    .filter(e => !isNaN(e.weight) && e.weight > 0)
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
  return entries[0] || null
}

export default function ProfileTab({ settings, updateSettings, theme, setTheme, initialView, onViewConsumed }) {
  const { user } = useAuth()
  const [view, setView] = useState(initialView || 'hub')
  const [sessions, setSessions] = useState([])
  const [prsCount, setPrsCount] = useState(0)
  const [latestWeight, setLatestWeight] = useState(null)

  const isAdmin = user?.email === ADMIN_EMAIL

  // Apply initialView if it changes (e.g. deep-link from another tab)
  useEffect(() => {
    if (initialView) {
      setView(initialView)
      if (onViewConsumed) onViewConsumed()
    }
  }, [initialView])

  useEffect(() => {
    FitnessDB.getSessions().then(setSessions)
    FitnessDB.getPRs().then(all => setPrsCount(Object.keys(all).length))
    if (isAdmin) fetchLatestWeight().then(w => setLatestWeight(w)).catch(() => {})
  }, [isAdmin])

  const completedSessions = sessions.filter(s => s.completed)
  const totalHours = (completedSessions.reduce((a, s) => a + (s.duration || 0), 0) / 3600).toFixed(1)

  const stats = { completedSessions: completedSessions.length, totalHours, prsCount }

  async function handleLogout() {
    await supabase.auth.signOut()
  }

  const goBack = () => setView('hub')

  if (view === 'body') {
    return <BodyInfoPage settings={settings} updateSettings={updateSettings} onBack={goBack} latestWeight={isAdmin ? latestWeight : null} />
  }
  if (view === 'goals') {
    return <GoalsPage settings={settings} updateSettings={updateSettings} onBack={goBack} />
  }
  if (view === 'prefs') {
    return <WorkoutPrefsPage settings={settings} updateSettings={updateSettings} onBack={goBack} />
  }
  if (view === 'settings') {
    return <SettingsPage sessions={sessions} onBack={goBack} />
  }
  if (view === 'appearance') {
    return <AppearancePage theme={theme} setTheme={setTheme} onBack={goBack} />
  }

  return (
    <ProfileHub
      user={user}
      stats={stats}
      onNavigate={setView}
      onLogout={handleLogout}
    />
  )
}
