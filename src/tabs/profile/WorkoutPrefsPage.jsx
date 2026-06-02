import PageShell from './PageShell'

export default function WorkoutPrefsPage({ settings, updateSettings, onBack }) {
  return (
    <PageShell title="Workout Preferences" onBack={onBack}>
      <SettingRow label="UNIT SYSTEM">
        <div className="toggle-pill" style={{ width: 140 }}>
          {['lbs', 'kg'].map(u => (
            <button key={u} className={`toggle-pill-btn${settings.unit === u ? ' active' : ''}`}
              onClick={() => updateSettings({ unit: u })}>
              {u.toUpperCase()}
            </button>
          ))}
        </div>
      </SettingRow>

      <SettingRow label="BAR WEIGHT">
        <div className="toggle-pill" style={{ width: 180 }}>
          {[45, 35].map(w => (
            <button key={w} className={`toggle-pill-btn${settings.barWeight === w ? ' active' : ''}`}
              onClick={() => updateSettings({ barWeight: w })}>
              {w} lbs
            </button>
          ))}
        </div>
      </SettingRow>

      <SettingRow label="DEFAULT WEIGHT INPUT">
        <div style={{ color: 'var(--text-secondary)', fontSize: 12, marginBottom: 6 }}>
          Used when adding a new exercise
        </div>
        <div className="toggle-pill">
          {[
            { value: 'barbell',    label: 'Barbell' },
            { value: 'dumbbell',   label: 'DB' },
            { value: 'direct',     label: 'Direct' },
            { value: 'machine',    label: 'Machine' },
            { value: 'bodyweight', label: 'BW' },
          ].map(o => (
            <button key={o.value}
              className={`toggle-pill-btn${(settings.defaultWeightMode || 'barbell') === o.value ? ' active' : ''}`}
              onClick={() => updateSettings({ defaultWeightMode: o.value })}>
              {o.label}
            </button>
          ))}
        </div>
      </SettingRow>

      <SettingRow label="WEEKLY WORKOUT GOAL">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn-icon" style={{ width: 40, height: 40, fontSize: 20 }}
            onClick={() => updateSettings({ weeklyGoal: Math.max(1, settings.weeklyGoal - 1) })}>−</button>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, minWidth: 32, textAlign: 'center' }}>
            {settings.weeklyGoal}
          </span>
          <button className="btn-icon" style={{ width: 40, height: 40, fontSize: 20, color: 'var(--accent)' }}
            onClick={() => updateSettings({ weeklyGoal: Math.min(7, settings.weeklyGoal + 1) })}>+</button>
          <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>days/week</span>
        </div>
      </SettingRow>
    </PageShell>
  )
}

function SettingRow({ label, children }) {
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="label-caps">{label}</div>
      {children}
    </div>
  )
}
