// Exports only AuthProvider (component) to satisfy react-refresh/only-export-components.
// useAuth and AuthContext are exported from their own files.
import { useEffect, useState } from 'react'
import { AuthContext } from './authContext'
import { supabase } from '../lib/supabase'

export function AuthProvider({ children }) {
  const [user, setUser]       = useState(undefined) // undefined = still loading
  const [session, setSession] = useState(undefined)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setUser(session?.user ?? null)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      setUser(session?.user ?? null)
      if (!session) clearUserLocalStorage()
    })

    return () => subscription.unsubscribe()
  }, [])

  return (
    <AuthContext.Provider value={{ user, session, loading: user === undefined }}>
      {children}
    </AuthContext.Provider>
  )
}

function clearUserLocalStorage() {
  const keysToRemove = [
    'active_workout_session',
    'active_workout_start',
    'ft_last_progress_photo_date',
    'ft_weekly_reminder',
    'workout_templates',
  ]
  keysToRemove.forEach(k => localStorage.removeItem(k))
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith('set_draft_')) localStorage.removeItem(key)
  }
}
