import { useState, useEffect, useRef } from 'react'

export default function RestTimer({ defaultSeconds = 90, onDismiss }) {
  const [remaining, setRemaining] = useState(defaultSeconds)
  const [running, setRunning] = useState(true)
  const intervalRef = useRef(null)

  useEffect(() => {
    if (running) {
      intervalRef.current = setInterval(() => {
        setRemaining(prev => {
          if (prev <= 1) { clearInterval(intervalRef.current); setRunning(false); return 0 }
          return prev - 1
        })
      }, 1000)
    }
    return () => clearInterval(intervalRef.current)
  }, [running])

  const mins = String(Math.floor(remaining / 60)).padStart(2, '0')
  const secs = String(remaining % 60).padStart(2, '0')

  return (
    <div style={{
      background: 'var(--surface-2)', border: '1px solid var(--border)',
      borderRadius: 12, padding: '10px 16px',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    }}>
      <div>
        <div className="label-caps" style={{ marginBottom: 2 }}>REST</div>
        <span style={{
          fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800,
          color: remaining === 0 ? 'var(--accent)' : 'var(--text)',
        }}>
          {mins}:{secs}
        </span>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn-icon" onClick={() => setRunning(r => !r)} style={{ fontSize: 18 }} aria-label={running ? 'Pause' : 'Resume'}>
          {running ? '⏸' : '▶'}
        </button>
        <button className="btn-icon" onClick={onDismiss} aria-label="Dismiss">✕</button>
      </div>
    </div>
  )
}
