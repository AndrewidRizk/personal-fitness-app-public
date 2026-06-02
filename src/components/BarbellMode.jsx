import { useState, useEffect } from 'react'

const PLATES = [
  { weight: 45, color: '#ef4444', label: '45' },
  { weight: 25, color: '#3b82f6', label: '25' },
  { weight: 10, color: '#22c55e', label: '10' },
  { weight: 5,  color: '#a855f7', label: '5'  },
  { weight: 2.5,color: '#f97316', label: '2.5'},
]

const PLATE_HEIGHTS = { 45: 64, 25: 52, 10: 42, 5: 34, 2.5: 26 }

function PlateDropdown({ onSelect, onClose }) {
  return (
    <div style={{
      position: 'absolute', zIndex: 50, background: '#1a1a1a',
      border: '1px solid var(--border)', borderRadius: 12, padding: 8,
      display: 'flex', flexDirection: 'column', gap: 4, minWidth: 120,
      bottom: 48,
    }}>
      {PLATES.map(p => (
        <button key={p.weight} onClick={() => { onSelect(p.weight); onClose() }}
          style={{
            background: 'none', border: 'none', color: 'var(--text)', cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px',
            borderRadius: 8, fontSize: 15, fontFamily: 'var(--font-display)', fontWeight: 700,
          }}>
          <span style={{ width: 16, height: 16, borderRadius: 3, background: p.color, flexShrink: 0 }} />
          {p.label} lbs
        </button>
      ))}
    </div>
  )
}

function PlateStack({ plates }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 2 }}>
      {plates.map((w, i) => {
        const plate = PLATES.find(p => p.weight === w) || PLATES[0]
        const h = PLATE_HEIGHTS[w] || 30
        return (
          <div key={i} style={{
            width: 14, height: h, background: plate.color,
            borderRadius: 3, border: '1px solid rgba(0,0,0,0.3)',
            flexShrink: 0,
          }} />
        )
      })}
    </div>
  )
}

function plateSummary(plates) {
  const counts = {}
  for (const w of plates) counts[w] = (counts[w] || 0) + 1
  return Object.entries(counts).sort((a,b) => b[0]-a[0])
}

// Calculate symmetric plate loading for a target weight per side
function calcPlatesForSide(perSide) {
  const plates = []
  let remaining = perSide
  for (const p of PLATES) {
    while (remaining >= p.weight - 0.001) {
      plates.push(p.weight)
      remaining -= p.weight
      remaining = Math.round(remaining * 10) / 10
    }
  }
  return plates
}

export default function BarbellMode({ barWeight = 45, onChange, onPlatesChange, targetWeight = 0, initialLeftPlates = [], initialRightPlates = [] }) {
  const [leftPlates, setLeftPlates] = useState(initialLeftPlates)
  const [rightPlates, setRightPlates] = useState(initialRightPlates)
  const [showLeft, setShowLeft] = useState(false)
  const [showRight, setShowRight] = useState(false)

  // When targetWeight changes (e.g. APPLY button), recalculate plates symmetrically
  useEffect(() => {
    if (!targetWeight) return
    const plateWeight = Math.max(0, targetWeight - barWeight)
    const perSide = plateWeight / 2
    const plates = calcPlatesForSide(perSide)
    setLeftPlates(plates)
    setRightPlates(plates)
    const actual = barWeight + plates.reduce((a, w) => a + w, 0) * 2
    onChange(actual)
    onPlatesChange?.(plates, plates)
  }, [targetWeight]) // eslint-disable-line react-hooks/exhaustive-deps

  const total = barWeight + leftPlates.reduce((a,w) => a+w, 0) + rightPlates.reduce((a,w) => a+w, 0)

  function addLeft(w) {
    const next = [...leftPlates, w]
    setLeftPlates(next)
    onChange(barWeight + next.reduce((a,x)=>a+x,0) + rightPlates.reduce((a,x)=>a+x,0))
    onPlatesChange?.(next, rightPlates)
  }
  function addRight(w) {
    const next = [...rightPlates, w]
    setRightPlates(next)
    onChange(barWeight + leftPlates.reduce((a,x)=>a+x,0) + next.reduce((a,x)=>a+x,0))
    onPlatesChange?.(leftPlates, next)
  }
  function removeLeft() {
    const next = leftPlates.slice(0, -1)
    setLeftPlates(next)
    onChange(barWeight + next.reduce((a,x)=>a+x,0) + rightPlates.reduce((a,x)=>a+x,0))
    onPlatesChange?.(next, rightPlates)
  }
  function removeRight() {
    const next = rightPlates.slice(0, -1)
    setRightPlates(next)
    onChange(barWeight + leftPlates.reduce((a,x)=>a+x,0) + next.reduce((a,x)=>a+x,0))
    onPlatesChange?.(leftPlates, next)
  }

  function mirrorLeft() {
    const next = [...leftPlates]
    setRightPlates(next)
    onChange(barWeight + leftPlates.reduce((a,x)=>a+x,0) + next.reduce((a,x)=>a+x,0))
    onPlatesChange?.(leftPlates, next)
  }
  function mirrorRight() {
    const next = [...rightPlates]
    setLeftPlates(next)
    onChange(barWeight + next.reduce((a,x)=>a+x,0) + rightPlates.reduce((a,x)=>a+x,0))
    onPlatesChange?.(next, rightPlates)
  }

  const leftSummary = plateSummary(leftPlates)
  const rightSummary = plateSummary(rightPlates)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ textAlign: 'center' }}>
        <div className="stat-number" style={{ fontSize: 48 }}>{total}</div>
        <div className="label-caps">LBS TOTAL</div>
      </div>

      {/* Bar visual */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0, position: 'relative', minHeight: 80 }}>
        {/* Left add button */}
        <div style={{ position: 'relative' }}>
          <button
            onClick={() => { setShowLeft(s => !s); setShowRight(false) }}
            style={{
              width: 32, height: 32, borderRadius: '50%', background: 'var(--accent)',
              border: 'none', color: '#000', fontSize: 20, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800,
              flexShrink: 0,
            }}
            aria-label="Add left plate"
          >+</button>
          {showLeft && <PlateDropdown onSelect={addLeft} onClose={() => setShowLeft(false)} />}
        </div>

        {/* Left plates — reversed so outermost is on the far side */}
        <div onClick={leftPlates.length > 0 ? removeLeft : undefined}
          style={{ display: 'flex', flexDirection: 'row-reverse', alignItems: 'center', cursor: leftPlates.length > 0 ? 'pointer' : 'default' }}>
          <PlateStack plates={[...leftPlates].reverse()} />
        </div>

        {/* Collar left */}
        <div style={{ width: 10, height: 28, background: '#555', borderRadius: '2px 0 0 2px', flexShrink: 0 }} />

        {/* Bar */}
        <div style={{ flex: 1, maxWidth: 120, height: 12, background: '#888', borderRadius: 2, flexShrink: 0 }} />

        {/* Collar right */}
        <div style={{ width: 10, height: 28, background: '#555', borderRadius: '0 2px 2px 0', flexShrink: 0 }} />

        {/* Right plates */}
        <div onClick={rightPlates.length > 0 ? removeRight : undefined}
          style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', cursor: rightPlates.length > 0 ? 'pointer' : 'default' }}>
          <PlateStack plates={rightPlates} />
        </div>

        {/* Right add button */}
        <div style={{ position: 'relative' }}>
          <button
            onClick={() => { setShowRight(s => !s); setShowLeft(false) }}
            style={{
              width: 32, height: 32, borderRadius: '50%', background: 'var(--accent)',
              border: 'none', color: '#000', fontSize: 20, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800,
              flexShrink: 0,
            }}
            aria-label="Add right plate"
          >+</button>
          {showRight && <PlateDropdown onSelect={addRight} onClose={() => setShowRight(false)} />}
        </div>
      </div>

      {/* Plate summary */}
      <div style={{ display: 'flex', gap: 16, justifyContent: 'center', flexWrap: 'wrap' }}>
        <div>
          <div className="label-caps" style={{ marginBottom: 6, textAlign: 'center' }}>LEFT</div>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'center' }}>
            {leftSummary.length === 0 && <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>–</span>}
            {leftSummary.map(([w, n]) => {
              const plate = PLATES.find(p => String(p.weight) === w)
              return (
                <span key={w} className="badge-amber" style={{ background: plate?.color + '22', color: plate?.color, borderColor: plate?.color + '55' }}>
                  {n}× {w}
                </span>
              )
            })}
          </div>
        </div>
        <div>
          <div className="label-caps" style={{ marginBottom: 6, textAlign: 'center' }}>RIGHT</div>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'center' }}>
            {rightSummary.length === 0 && <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>–</span>}
            {rightSummary.map(([w, n]) => {
              const plate = PLATES.find(p => String(p.weight) === w)
              return (
                <span key={w} className="badge-amber" style={{ background: plate?.color + '22', color: plate?.color, borderColor: plate?.color + '55' }}>
                  {n}× {w}
                </span>
              )
            })}
          </div>
        </div>
      </div>
      {/* Mirror buttons */}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
        <button
          onClick={mirrorLeft}
          disabled={leftPlates.length === 0}
          style={{
            background: leftPlates.length > 0 ? 'var(--surface-2)' : 'transparent',
            border: '1px solid var(--border)', borderRadius: 10,
            color: leftPlates.length > 0 ? 'var(--text)' : 'var(--text-muted)',
            padding: '6px 14px', fontSize: 12, cursor: leftPlates.length > 0 ? 'pointer' : 'default',
            fontFamily: 'var(--font-display)', fontWeight: 700, letterSpacing: '0.04em',
            opacity: leftPlates.length > 0 ? 1 : 0.4,
          }}
          aria-label="Mirror left plates to right"
        >
          ← MIRROR LEFT
        </button>
        <button
          onClick={mirrorRight}
          disabled={rightPlates.length === 0}
          style={{
            background: rightPlates.length > 0 ? 'var(--surface-2)' : 'transparent',
            border: '1px solid var(--border)', borderRadius: 10,
            color: rightPlates.length > 0 ? 'var(--text)' : 'var(--text-muted)',
            padding: '6px 14px', fontSize: 12, cursor: rightPlates.length > 0 ? 'pointer' : 'default',
            fontFamily: 'var(--font-display)', fontWeight: 700, letterSpacing: '0.04em',
            opacity: rightPlates.length > 0 ? 1 : 0.4,
          }}
          aria-label="Mirror right plates to left"
        >
          MIRROR RIGHT →
        </button>
      </div>

      <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 12 }}>
        Tap plate to remove · Bar: {barWeight} lbs
      </div>
    </div>
  )
}
