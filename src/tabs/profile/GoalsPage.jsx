import PageShell from './PageShell'

const GOALS = [
  { value: 'aggressive_cut', label: 'Hard Cut', desc: 'Aggressive deficit — maximum fat loss' },
  { value: 'cut',            label: 'Cut',      desc: 'Moderate deficit — steady fat loss' },
  { value: 'maintain',       label: 'Maintain', desc: 'Maintenance calories' },
  { value: 'bulk',           label: 'Bulk',     desc: 'Surplus — building muscle' },
]

export default function GoalsPage({ settings, updateSettings, onBack }) {
  const current = settings.calorieGoal || 'maintain'

  return (
    <PageShell title="Goals" onBack={onBack}>
      <div className="card">
        <div className="label-caps" style={{ marginBottom: 6 }}>CALORIE GOAL</div>
        <div style={{ color: 'var(--text-secondary)', fontSize: 12, marginBottom: 16 }}>
          Adjusts how workout calories are estimated. Cut = underestimate (safer for a deficit).
          Bulk = overestimate (helps justify your surplus).
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {GOALS.map(g => (
            <button
              key={g.value}
              onClick={() => updateSettings({ calorieGoal: g.value })}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                background: current === g.value ? 'var(--accent-dim)' : 'var(--surface-2)',
                border: `1px solid ${current === g.value ? 'var(--accent)' : 'var(--border)'}`,
                borderRadius: 12, padding: '12px 14px', cursor: 'pointer', textAlign: 'left',
                transition: 'all 0.15s ease',
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: 15, color: current === g.value ? 'var(--accent)' : 'var(--text)' }}>
                  {g.label}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{g.desc}</div>
              </div>
              {current === g.value && (
                <span style={{ color: 'var(--accent)', fontSize: 18, flexShrink: 0 }}>✓</span>
              )}
            </button>
          ))}
        </div>
        <div style={{ marginTop: 12, fontSize: 11, color: 'var(--text-muted)', fontStyle: 'italic' }}>
          Calorie figures are estimates based on MET formulas and body weight. Individual results vary.
        </div>
      </div>
    </PageShell>
  )
}
