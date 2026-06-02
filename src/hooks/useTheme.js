import { useState, useEffect } from 'react'

const STORAGE_KEY = 'fittrack-theme'
export const THEMES = ['fittrack', 'white', 'vscode']

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme)
}

export function useTheme() {
  const [theme, setThemeState] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY)
    return THEMES.includes(saved) ? saved : 'fittrack'
  })

  useEffect(() => {
    applyTheme(theme)
    localStorage.setItem(STORAGE_KEY, theme)
  }, [theme])

  return [theme, setThemeState]
}

// Call once at boot (before React renders) to avoid flash of wrong theme
export function initTheme() {
  const saved = localStorage.getItem(STORAGE_KEY)
  applyTheme(THEMES.includes(saved) ? saved : 'fittrack')
}
