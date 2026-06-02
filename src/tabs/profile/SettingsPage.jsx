import { useState } from 'react'
import FitnessDB from '../../db/FitnessDB'
import PageShell from './PageShell'

export default function SettingsPage({ sessions, onBack }) {
  const [reminderEnabled, setReminderEnabled] = useState(() => FitnessDB.getWeeklyReminderEnabled())
  const [notifPermission, setNotifPermission] = useState(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  )

  const sizeEst = (JSON.stringify(sessions).length / 1024).toFixed(1)

  async function toggleReminder() {
    const next = !reminderEnabled
    if (next && notifPermission !== 'granted') {
      const result = await FitnessDB.requestNotificationPermission()
      setNotifPermission(result)
      if (result !== 'granted') return
    }
    FitnessDB.setWeeklyReminderEnabled(next)
    setReminderEnabled(next)
  }

  async function handleExport() {
    const data = await FitnessDB.exportAll()
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `fittrack-export-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <PageShell title="Settings" onBack={onBack}>
      {/* Notifications */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="label-caps">WEEKLY PROGRESS PHOTO REMINDER</div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
              {reminderEnabled
                ? "You'll be reminded every 7 days to snap a progress photo"
                : "Get a notification when it's time for your weekly check-in"}
            </div>
            {notifPermission === 'denied' && (
              <div style={{ color: 'var(--danger)', fontSize: 12, marginTop: 4 }}>
                Notifications blocked — enable them in browser settings
              </div>
            )}
            {notifPermission === 'unsupported' && (
              <div style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 4 }}>
                Notifications not supported on this device
              </div>
            )}
          </div>
          <button
            onClick={toggleReminder}
            aria-pressed={reminderEnabled}
            aria-label="Toggle weekly reminder"
            style={{
              width: 52, height: 30, borderRadius: 15, border: 'none', cursor: 'pointer',
              background: reminderEnabled ? 'var(--accent)' : 'var(--surface-2)',
              position: 'relative', transition: 'background 0.2s ease', flexShrink: 0,
              outline: 'none',
            }}
          >
            <div style={{
              width: 22, height: 22, borderRadius: '50%', background: '#fff',
              position: 'absolute', top: 4,
              left: reminderEnabled ? 26 : 4,
              transition: 'left 0.2s ease',
              boxShadow: '0 1px 4px rgba(0,0,0,0.4)',
            }} />
          </button>
        </div>
      </div>

      {/* Data */}
      <div className="card">
        <div className="label-caps" style={{ marginBottom: 10 }}>DATA</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
          <div style={{ background: 'var(--surface-2)', borderRadius: 10, padding: '10px 12px' }}>
            <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>Sessions stored</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800, color: 'var(--text)' }}>{sessions.length}</div>
          </div>
          <div style={{ background: 'var(--surface-2)', borderRadius: 10, padding: '10px 12px' }}>
            <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>Approx. size</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800, color: 'var(--text)' }}>{sizeEst} KB</div>
          </div>
        </div>
        <button className="btn-secondary" style={{ width: '100%' }} onClick={handleExport}>
          📤 EXPORT ALL DATA (JSON)
        </button>
      </div>

      {/* About */}
      <div className="card" style={{ color: 'var(--text-muted)', fontSize: 13 }}>
        <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 16, textTransform: 'uppercase', marginBottom: 8, color: 'var(--text)' }}>
          FitTrack
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <FeatureTag icon="🏋️" text="Barbell, Dumbbell, Machine, Bodyweight, Direct" />
          <FeatureTag icon="⚡" text="Supersets & drop sets" />
          <FeatureTag icon="⏱" text="Reps or seconds per set" />
          <FeatureTag icon="🏃" text="GPS & treadmill run tracking" />
          <FeatureTag icon="📸" text="Progress photos & body stats" />
          <FeatureTag icon="🔗" text="Synced with Personal Journal" />
        </div>
        <div style={{ marginTop: 12, color: 'var(--text-muted)', fontSize: 11 }}>
          All workout data stored securely in your database. v1.1.0
        </div>
      </div>
    </PageShell>
  )
}

function FeatureTag({ icon, text }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <span style={{ fontSize: 14, flexShrink: 0 }}>{icon}</span>
      <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{text}</span>
    </div>
  )
}
