import PageShell from './PageShell'

const THEMES = [
  {
    id: 'fittrack',
    name: 'FitTrack',
    desc: 'The signature dark aesthetic — amber on black',
    preview: { bg: '#000', surface: '#0f0f0f', accent: '#fbbf24', text: '#fff' },
  },
  {
    id: 'white',
    name: 'White',
    desc: 'Clean light theme — minimal and sharp',
    preview: { bg: '#f2f2f7', surface: '#fff', accent: '#d97706', text: '#111' },
  },
  {
    id: 'vscode',
    name: 'Dark',
    desc: 'Technical dark theme — inspired by the editor',
    preview: { bg: '#1e1e1e', surface: '#252526', accent: '#569cd6', text: '#d4d4d4' },
  },
]

export default function AppearancePage({ theme, setTheme, onBack }) {
  return (
    <PageShell title="Appearance" onBack={onBack}>
      <div style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 4 }}>
        Choose a theme. Your selection is saved and persists across sessions.
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {THEMES.map(t => {
          const active = theme === t.id
          return (
            <button
              key={t.id}
              onClick={() => setTheme(t.id)}
              style={{
                display: 'flex', alignItems: 'center', gap: 14,
                background: active ? 'var(--accent-dim)' : 'var(--surface)',
                border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                borderRadius: 'var(--radius)', padding: '14px 16px',
                cursor: 'pointer', textAlign: 'left', width: '100%',
                transition: 'all 0.15s ease',
              }}
            >
              {/* Mini preview swatch */}
              <div style={{
                width: 48, height: 48, borderRadius: 10, flexShrink: 0, overflow: 'hidden',
                border: '1px solid rgba(128,128,128,0.2)',
                background: t.preview.bg,
                display: 'flex', flexDirection: 'column', padding: 5, gap: 3,
              }}>
                <div style={{ background: t.preview.surface, borderRadius: 4, flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <div style={{ width: 14, height: 3, borderRadius: 2, background: t.preview.accent }} />
                </div>
                <div style={{ display: 'flex', gap: 2 }}>
                  <div style={{ flex: 1, height: 6, borderRadius: 2, background: t.preview.surface }} />
                  <div style={{ flex: 1, height: 6, borderRadius: 2, background: t.preview.accent, opacity: 0.6 }} />
                </div>
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 15, color: active ? 'var(--accent)' : 'var(--text)' }}>
                  {t.name}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{t.desc}</div>
              </div>

              {active && (
                <span style={{ color: 'var(--accent)', fontSize: 20, flexShrink: 0 }}>✓</span>
              )}
            </button>
          )
        })}
      </div>
    </PageShell>
  )
}
