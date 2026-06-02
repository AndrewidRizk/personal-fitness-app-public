import { useState } from 'react'

const STEPS = [2.5, 5, 10]

export default function DumbbellMode({ value, onChange, unit }) {
  const [stepIdx, setStepIdx] = useState(1)
  const step = STEPS[stepIdx]

  function adjust(delta) {
    onChange(Math.max(0, Math.round((value + delta) * 10) / 10))
  }

  const total = value * 2
  const kgEquiv = unit === 'lbs'
    ? (total / 2.20462).toFixed(1)
    : (total * 2.20462).toFixed(1)
  const altUnit = unit === 'lbs' ? 'kg' : 'lbs'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'center' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <button
          className="btn-icon"
          style={{ width: 52, height: 52, fontSize: 28, fontWeight: 800 }}
          onClick={() => adjust(-step)}
          aria-label="Decrease weight"
        >−</button>

        <div style={{ textAlign: 'center', minWidth: 140 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 6 }}>
            <input
              type="number"
              value={value}
              onChange={e => onChange(Math.max(0, parseFloat(e.target.value) || 0))}
              style={{
                width: 100, textAlign: 'center', fontSize: 42,
                fontFamily: 'var(--font-display)', fontWeight: 800, padding: '8px 4px',
                background: 'transparent', border: 'none', borderBottom: '2px solid var(--accent)',
                borderRadius: 0, color: 'var(--text)',
              }}
            />
            <span style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              {unit}
            </span>
          </div>
          <div style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 2 }}>
            per dumbbell
          </div>
          <div style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 2, fontFamily: 'var(--font-display)', fontWeight: 700 }}>
            🏋️ {total} {unit} total · ≈ {kgEquiv} {altUnit}
          </div>
        </div>

        <button
          className="btn-icon"
          style={{ width: 52, height: 52, fontSize: 28, fontWeight: 800, color: 'var(--accent)' }}
          onClick={() => adjust(step)}
          aria-label="Increase weight"
        >+</button>
      </div>

      <div>
        <div className="label-caps" style={{ textAlign: 'center', marginBottom: 8 }}>STEP SIZE</div>
        <div className="toggle-pill" style={{ width: 180 }}>
          {STEPS.map((s, i) => (
            <button
              key={s}
              className={`toggle-pill-btn${stepIdx === i ? ' active' : ''}`}
              onClick={() => setStepIdx(i)}
            >{s}</button>
          ))}
        </div>
      </div>
    </div>
  )
}
