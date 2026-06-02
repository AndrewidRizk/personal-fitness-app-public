import { useState, useCallback, useEffect } from 'react'
import FitnessDB from '../db/FitnessDB'
import { useAuth } from '../auth/useAuth'

const DEFAULTS = {
  unit:        'lbs',
  barWeight:   45,
  restTimer:   90,
  weeklyGoal:  4,
  calorieGoal: 'maintain',
  rapidApiKey: '',
  unsplashKey: '',
}

export function useSettings() {
  const { user } = useAuth()
  const [settings, setSettingsState] = useState(DEFAULTS)

  // Reload settings whenever the logged-in user changes
  useEffect(() => {
    if (!user) { setSettingsState(DEFAULTS); return } // eslint-disable-line react-hooks/exhaustive-deps
    FitnessDB.getSettings().then(setSettingsState).catch(console.error)
  }, [user?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const updateSettings = useCallback((updates) => {
    setSettingsState(prev => {
      const next = { ...prev, ...updates }
      FitnessDB.saveSettings(next).catch(console.error)
      return next
    })
  }, [])

  return [settings, updateSettings]
}
