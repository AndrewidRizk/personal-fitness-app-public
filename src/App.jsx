import { useState, useEffect } from 'react'
import FitnessDB from './db/FitnessDB'
import BottomNav from './components/BottomNav'
import HomeTab from './tabs/HomeTab'
import WorkoutTab from './tabs/WorkoutTab'
import HistoryTab from './tabs/HistoryTab'
import ProgressTab from './tabs/ProgressTab'
import ProfileTab from './tabs/ProfileTab'
import { useWorkout } from './hooks/useWorkout'
import { useSettings } from './hooks/useSettings'
import { useTheme } from './hooks/useTheme'
import { useAuth } from './auth/useAuth'
import LoginPage from './auth/LoginPage'

export default function App() {
  const { user, loading } = useAuth()
  const workout = useWorkout()
  const [tab, setTab] = useState(() => workout.session ? 'workout' : 'home')
  const [settings, updateSettings] = useSettings()
  const [theme, setTheme] = useTheme()
  // When navigating to Profile from another tab, optionally open a sub-view directly
  const [profileInitialView, setProfileInitialView] = useState(null)
  // Incremented each time the user lands on Home so HomeTab always reloads fresh data
  const [homeRefreshKey, setHomeRefreshKey] = useState(0)

  // Navigate to workout tab if a live session exists, otherwise home.
  // Runs when the logged-in user changes (login / account switch).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (user) setTab(workout.session ? 'workout' : 'home')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  // Fire push notification if weekly reminder is enabled and photo is overdue
  useEffect(() => {
    if (!user) return
    if (!FitnessDB.getWeeklyReminderEnabled()) return
    if (!FitnessDB.needsWeeklyProgressPhoto()) return
    FitnessDB.fireProgressPhotoNotification()
  }, [user])

  if (loading) {
    return (
      <div className="auth-loading">
        <div className="auth-loading-spinner" />
      </div>
    )
  }

  if (!user) return <LoginPage />

  function handleStartWorkout(sport = 'gym') {
    workout.startWorkout(sport)
    setTab('workout')
  }

  function handleStartTemplate(template) {
    workout.startWorkout('gym', template.exercises, template.name || '')
    setTab('workout')
  }

  function goToProgress() {
    setTab('progress')
  }

  function goToWorkoutTab() {
    setTab('workout')
  }

  function goToBodyInfo() {
    setProfileInitialView('body')
    setTab('profile')
  }

  function goHome() {
    navigateTab('home')
  }

  function navigateTab(next) {
    if (next === 'home') setHomeRefreshKey(k => k + 1)
    setTab(next)
  }

  return (
    <div className="app-shell">
      <div className="tab-content">
        {tab === 'home' && (
          <HomeTab
            settings={settings}
            refreshKey={homeRefreshKey}
            onStartWorkout={goToWorkoutTab}
            onStartTemplate={handleStartTemplate}
            onGoToProgress={goToProgress}
          />
        )}
        {tab === 'workout' && (
          <WorkoutTab
            workout={workout}
            settings={settings}
            setTab={navigateTab}
            resumedSession={!!workout.session}
          />
        )}
        {tab === 'history' && (
          <HistoryTab
            settings={settings}
            onStartWorkout={handleStartWorkout}
          />
        )}
        {tab === 'progress' && (
          <ProgressTab
            settings={settings}
            updateSettings={updateSettings}
            onGoToBodyInfo={goToBodyInfo}
          />
        )}
        {tab === 'profile' && (
          <ProfileTab
            settings={settings}
            updateSettings={updateSettings}
            theme={theme}
            setTheme={setTheme}
            initialView={profileInitialView}
            onViewConsumed={() => setProfileInitialView(null)}
          />
        )}
      </div>
      <BottomNav tab={tab} setTab={navigateTab} hasActiveWorkout={!!workout.session} />
    </div>
  )
}
