import { useState, useEffect } from 'react'
import FitnessDB from '../../db/FitnessDB'
import PageShell from './PageShell'

export default function BodyInfoPage({ settings, updateSettings, onBack, latestWeight }) {
  const [bodyStats, setBodyStats] = useState([])
  const [showAdd, setShowAdd] = useState(false)
  const [weightVal, setWeightVal] = useState('')
  const [weightDate, setWeightDate] = useState(new Date().toISOString().slice(0, 10))

  useEffect(() => {
    FitnessDB.getBodyStats().then(stats => {
      setBodyStats(stats)
    })
  }, [])

  const latestBodyStat = bodyStats[0] || null
  // Resolve the displayed current weight: journal (admin), then body_stats, then settings.bodyWeight
  const displayWeight = latestWeight
    ? { weight: latestWeight.weight, unit: 'kg', source: 'journal', date: latestWeight.dateKey }
    : latestBodyStat
    ? { weight: latestBodyStat.weight, unit: latestBodyStat.unit || settings.unit, source: 'log', date: latestBodyStat.date }
    : settings.bodyWeight
    ? { weight: settings.bodyWeight, unit: settings.unit, source: 'profile', date: null }
    : null

  async function handleAddWeight() {
    const w = parseFloat(weightVal)
    if (!w || w <= 0) return
    await FitnessDB.addBodyStat({
      weight: w,
      date: weightDate,
      notes: '',
      unit: settings.unit,
    })
    // Also sync to settings.bodyWeight so calories page works immediately
    await updateSettings({ bodyWeight: w })
    const updated = await FitnessDB.getBodyStats()
    setBodyStats(updated)
    setShowAdd(false)
    setWeightVal('')
    setWeightDate(new Date().toISOString().slice(0, 10))
  }

  function fmtDate(str) {
    if (!str) return ''
    const [y, m, d] = str.slice(0, 10).split('-').map(Number)
    return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  }

  return (
    <PageShell title="Body Information" onBack={onBack}>
      {/* Current weight card */}
      <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ flex: 1 }}>
          <div className="label-caps" style={{ marginBottom: 4 }}>CURRENT WEIGHT</div>
          {displayWeight ? (
            <>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                <span style={{ fontFamily: 'var(--font-display)', fontSize: 32, fontWeight: 800, color: 'var(--accent)' }}>
                  {displayWeight.weight}
                </span>
                <span style={{ color: 'var(--text-muted)', fontSize: 14 }}>{displayWeight.unit}</span>
              </div>
              <div style={{ color: 'var(--text-muted)', fontSize: 11, marginTop: 2 }}>
                {displayWeight.source === 'journal' && `📓 from journal · ${displayWeight.date}`}
                {displayWeight.source === 'log' && `📊 from weight log · ${fmtDate(displayWeight.date)}`}
                {displayWeight.source === 'profile' && '📝 from profile settings'}
              </div>
            </>
          ) : (
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>No weight logged yet</div>
          )}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
          <span style={{ fontSize: 36 }}>⚖️</span>
          <button
            onClick={() => setShowAdd(s => !s)}
            style={{
              background: 'var(--accent)', color: '#000', border: 'none',
              borderRadius: 8, padding: '6px 12px', fontSize: 12,
              fontFamily: 'var(--font-display)', fontWeight: 800, cursor: 'pointer',
              textTransform: 'uppercase',
            }}
          >
            {showAdd ? 'Cancel' : '+ Log Weight'}
          </button>
        </div>
      </div>

      {/* Add weight form */}
      {showAdd && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="label-caps">LOG WEIGHT</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: 11, marginBottom: 4 }}>WEIGHT ({settings.unit})</div>
              <input
                type="number"
                placeholder={`e.g. ${settings.unit === 'kg' ? '75' : '165'}`}
                value={weightVal}
                onChange={e => setWeightVal(e.target.value)}
                min="1" max="500"
              />
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: 11, marginBottom: 4 }}>DATE</div>
              <input type="date" value={weightDate} onChange={e => setWeightDate(e.target.value)} />
            </div>
          </div>
          <button className="btn-primary" onClick={handleAddWeight} disabled={!weightVal}>
            SAVE WEIGHT
          </button>
        </div>
      )}

      {/* Body profile card */}
      <div className="card">
        <div className="label-caps" style={{ marginBottom: 10 }}>BODY PROFILE</div>
        <div style={{ color: 'var(--text-secondary)', fontSize: 12, marginBottom: 12 }}>
          Used for daily calorie targets. Activity level is inferred automatically from your workout history.
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div>
            <div style={{ color: 'var(--text-muted)', fontSize: 11, marginBottom: 4 }}>AGE</div>
            <input type="number" placeholder="25" min="10" max="100"
              value={settings.age || ''}
              onChange={e => updateSettings({ age: e.target.value ? Number(e.target.value) : undefined })}
            />
          </div>
          <div>
            <div style={{ color: 'var(--text-muted)', fontSize: 11, marginBottom: 4 }}>HEIGHT (cm)</div>
            <input type="number" placeholder="175" min="100" max="250"
              value={settings.heightCm || ''}
              onChange={e => updateSettings({ heightCm: e.target.value ? Number(e.target.value) : undefined })}
            />
          </div>
        </div>
        <div style={{ marginTop: 10 }}>
          <div style={{ color: 'var(--text-muted)', fontSize: 11, marginBottom: 6 }}>SEX</div>
          <div className="toggle-pill" style={{ width: 160 }}>
            {[{ v: 'male', l: 'Male' }, { v: 'female', l: 'Female' }].map(o => (
              <button key={o.v} className={`toggle-pill-btn${(settings.sex || 'male') === o.v ? ' active' : ''}`}
                onClick={() => updateSettings({ sex: o.v })}>
                {o.l}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Weight log preview (last 3) */}
      {bodyStats.length > 0 && (
        <div className="card">
          <div className="label-caps" style={{ marginBottom: 8 }}>RECENT WEIGHT ENTRIES</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {bodyStats.slice(0, 3).map(s => (
              <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>{fmtDate(s.date)}</span>
                <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 15 }}>
                  {s.weight} <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{s.unit || settings.unit}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </PageShell>
  )
}
