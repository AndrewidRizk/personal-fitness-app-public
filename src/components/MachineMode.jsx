import { useState, useEffect } from 'react'

export default function MachineMode({ value, onChange, unit }) {
  const [inputVal, setInputVal] = useState(String(value || ''))

  // Sync display when value changes externally (e.g. APPLY button)
  useEffect(() => {
    if (parseFloat(inputVal) !== value) setInputVal(String(value || ''))
  }, [value]) // eslint-disable-line react-hooks/exhaustive-deps

  function commit(v) {
    const n = Math.max(0, parseFloat(v) || 0)
    setInputVal(String(n))
    onChange(n)
  }

  function adjust(delta) {
    const next = Math.max(0, (value || 0) + delta)
    setInputVal(String(next))
    onChange(next)
  }

  const altUnit = unit === 'lbs' ? 'kg' : 'lbs'
  const altVal = unit === 'lbs'
    ? (value / 2.20462).toFixed(1)
    : (value * 2.20462).toFixed(1)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'center' }}>
      <div style={{ display: 'flex', gap: 12, width: '100%' }}>
        <button
          className="btn-primary"
          style={{ background: 'var(--surface-2)', color: 'var(--accent)', border: '1px solid var(--accent)', fontSize: 20 }}
          onClick={() => adjust(-5)}
        >− 5 {unit}</button>
        <button
          className="btn-primary"
          style={{ fontSize: 20 }}
          onClick={() => adjust(5)}
        >+ 5 {unit}</button>
      </div>

      <div style={{ textAlign: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 8 }}>
          <input
            type="number"
            value={inputVal}
            onChange={e => setInputVal(e.target.value)}
            onBlur={e => commit(e.target.value)}
            style={{
              width: 120, textAlign: 'center', fontSize: 52,
              fontFamily: 'var(--font-display)', fontWeight: 800, padding: '4px',
              background: 'transparent', border: 'none', borderBottom: '2px solid var(--accent)',
              borderRadius: 0, color: 'var(--text)',
            }}
          />
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
            {unit}
          </span>
        </div>
        <div style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 4 }}>
          ≈ {altVal} {altUnit}
        </div>
      </div>
    </div>
  )
}
