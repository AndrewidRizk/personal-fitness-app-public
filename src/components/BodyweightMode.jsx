import { useState } from 'react'

export default function BodyweightMode({ value, onChange, unit }) {
  const [addLoad, setAddLoad] = useState(false)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
      {/* Bodyweight badge */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        background: 'rgba(251,191,36,0.1)', border: '1px solid rgba(251,191,36,0.3)',
        borderRadius: 14, padding: '10px 20px',
      }}>
        <span style={{ fontSize: 22 }}>🏋️</span>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 800, color: 'var(--accent)' }}>
            BODYWEIGHT
          </div>
          {addLoad && value > 0 && (
            <div style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
              + {value} {unit} added load
            </div>
          )}
        </div>
      </div>

      {/* Extra load toggle */}
      <button
        onClick={() => { setAddLoad(v => !v); if (addLoad) onChange(0) }}
        style={{
          background: 'none', border: '1px solid var(--border)', borderRadius: 10,
          color: addLoad ? 'var(--accent)' : 'var(--text-muted)', fontSize: 12,
          fontFamily: 'var(--font-display)', fontWeight: 700, padding: '6px 14px',
          cursor: 'pointer', letterSpacing: '0.04em',
        }}
      >
        {addLoad ? '✓ ADDED LOAD' : '+ ADD LOAD (vest/belt)'}
      </button>

      {/* Load input */}
      {addLoad && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <button className="btn-icon" style={{ width: 44, height: 44, fontSize: 24 }}
            onClick={() => onChange(Math.max(0, value - 5))}>−</button>
          <div style={{ textAlign: 'center', minWidth: 90 }}>
            <input
              type="number"
              value={value}
              onChange={e => onChange(Math.max(0, parseFloat(e.target.value) || 0))}
              style={{
                width: 80, textAlign: 'center', fontSize: 36,
                fontFamily: 'var(--font-display)', fontWeight: 800,
                background: 'transparent', border: 'none',
                borderBottom: '2px solid var(--accent)', borderRadius: 0,
                color: 'var(--text)', padding: '4px',
              }}
            />
            <div style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 2 }}>{unit}</div>
          </div>
          <button className="btn-icon" style={{ width: 44, height: 44, fontSize: 24, color: 'var(--accent)' }}
            onClick={() => onChange(value + 5)}>+</button>
        </div>
      )}
    </div>
  )
}
