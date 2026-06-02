export default function ProfileHub({ user, stats, onNavigate, onLogout }) {
  const { completedSessions, totalHours, prsCount } = stats

  const sections = [
    {
      id: 'body',
      icon: '📏',
      title: 'Body Information',
      desc: 'Height, age, sex, body stats',
    },
    {
      id: 'goals',
      icon: '🎯',
      title: 'Goals',
      desc: 'Calorie goal, fitness targets',
    },
    {
      id: 'prefs',
      icon: '⚙️',
      title: 'Workout Preferences',
      desc: 'Units, bar weight, weekly goal',
    },
    {
      id: 'settings',
      icon: '🔔',
      title: 'Settings',
      desc: 'Notifications, data export',
    },
    {
      id: 'appearance',
      icon: '🎨',
      title: 'Appearance',
      desc: 'App theme and visual style',
    },
  ]

  return (
    <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, textTransform: 'uppercase' }}>
        Profile
      </div>

      {/* User card */}
      {user && (
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          {user.user_metadata?.avatar_url ? (
            <img
              src={user.user_metadata.avatar_url}
              alt="Profile"
              style={{ width: 56, height: 56, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
            />
          ) : (
            <div style={{
              width: 56, height: 56, borderRadius: '50%', background: 'var(--accent-dim)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 22, fontWeight: 700, color: 'var(--accent)', flexShrink: 0,
            }}>
              {(user.user_metadata?.full_name || user.email || '?')[0].toUpperCase()}
            </div>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 16, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {user.user_metadata?.full_name || 'No name'}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {user.email}
            </div>
          </div>
          <button
            onClick={onLogout}
            style={{
              background: 'var(--surface-2)', border: '1px solid var(--border)',
              borderRadius: 10, padding: '7px 14px', color: 'var(--text-secondary)',
              fontSize: 13, fontWeight: 600, cursor: 'pointer', flexShrink: 0,
            }}
          >
            Sign out
          </button>
        </div>
      )}

      {/* Stats strip */}
      <div className="card" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 0 }}>
        <StatBlock label="WORKOUTS" value={completedSessions} />
        <StatBlock label="HOURS" value={totalHours} divider />
        <StatBlock label="PRs" value={prsCount} divider />
      </div>

      {/* Nav cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {sections.map(s => (
          <button
            key={s.id}
            onClick={() => onNavigate(s.id)}
            style={{
              display: 'flex', alignItems: 'center', gap: 14,
              background: 'var(--surface)', border: '1px solid var(--border)',
              borderRadius: 'var(--radius)', padding: '14px 16px',
              cursor: 'pointer', textAlign: 'left', width: '100%',
              transition: 'background 0.15s ease',
            }}
            onMouseEnter={e => e.currentTarget.style.background = 'var(--surface-2)'}
            onMouseLeave={e => e.currentTarget.style.background = 'var(--surface)'}
          >
            <span style={{ fontSize: 22, flexShrink: 0 }}>{s.icon}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--text)' }}>{s.title}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{s.desc}</div>
            </div>
            <span style={{ color: 'var(--text-muted)', fontSize: 18, flexShrink: 0 }}>›</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function StatBlock({ label, value, divider }) {
  return (
    <div style={{
      textAlign: 'center', flex: 1, padding: '10px 0',
      borderLeft: divider ? '1px solid var(--border)' : 'none',
    }}>
      <div style={{ color: 'var(--text-muted)', fontSize: 10, fontFamily: 'var(--font-display)', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', marginBottom: 4 }}>{label}</div>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 800, color: 'var(--accent)' }}>{value}</div>
    </div>
  )
}
