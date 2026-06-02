export default function PageShell({ title, onBack, children }) {
  return (
    <div style={{ padding: '0 16px calc(var(--nav-height, 68px) + 24px + env(safe-area-inset-bottom))' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '16px 0 20px' }}>
        <button
          onClick={onBack}
          aria-label="Back to profile"
          style={{
            background: 'var(--surface-2)', border: '1px solid var(--border)',
            borderRadius: 10, width: 36, height: 36, display: 'flex', alignItems: 'center',
            justifyContent: 'center', cursor: 'pointer', fontSize: 18, color: 'var(--text-secondary)',
            flexShrink: 0,
          }}
        >
          ‹
        </button>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, textTransform: 'uppercase', color: 'var(--text)' }}>
          {title}
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {children}
      </div>
    </div>
  )
}
