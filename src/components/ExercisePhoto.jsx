import { useState, useEffect, useRef } from 'react'
import FitnessDB from '../db/FitnessDB'

/**
 * Shows a photo/GIF for an exercise.
 * - Known exercises: uses gifUrl (remote), with IDB cache for custom override
 * - Unknown / custom: shows upload button, saves to IDB
 */
export default function ExercisePhoto({ exercise, size = 'full' }) {
  const [src, setSrc] = useState(null)
  const [loading, setLoading] = useState(true)
  const [imgError, setImgError] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef()

  const isSmall = size === 'small'
  const h = isSmall ? 80 : 180

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setImgError(false)
      // Check IDB for a custom override first
      const stored = await FitnessDB.getExercisePhoto(exercise.name)
      if (cancelled) return
      if (stored?.dataUrl) {
        setSrc(stored.dataUrl)
        setLoading(false)
        return
      }
      // Fall back to the static gifUrl
      if (exercise.gifUrl) {
        setSrc(exercise.gifUrl)
        setLoading(false)
        return
      }
      // No photo at all
      setSrc(null)
      setLoading(false)
    }
    load()
    return () => { cancelled = true }
  }, [exercise.name, exercise.gifUrl])

  function handleFile(e) {
    const file = e.target.files[0]
    if (!file) return
    setUploading(true)
    const reader = new FileReader()
    reader.onload = ev => {
      const img = new Image()
      img.onload = async () => {
        const canvas = document.createElement('canvas')
        const scale = Math.min(1, 800 / img.width)
        canvas.width = img.width * scale
        canvas.height = img.height * scale
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82)
        await FitnessDB.setExercisePhoto(exercise.name, dataUrl)
        setSrc(dataUrl)
        setImgError(false)
        setUploading(false)
      }
      img.src = ev.target.result
    }
    reader.readAsDataURL(file)
  }

  async function handleRemoveCustom() {
    await FitnessDB.deleteExercisePhoto(exercise.name)
    setSrc(exercise.gifUrl || null)
    setImgError(false)
  }

  // Determine if we're currently showing the custom override
  const [hasCustom, setHasCustom] = useState(false)
  useEffect(() => {
    FitnessDB.getExercisePhoto(exercise.name).then(r => setHasCustom(!!r?.dataUrl))
  }, [exercise.name, src])

  const showPlaceholder = !loading && (!src || imgError)

  return (
    <div style={{ position: 'relative', width: '100%', height: h, borderRadius: 12, overflow: 'hidden', background: 'var(--surface-2)', flexShrink: 0 }}>
      {/* Image */}
      {src && !imgError && (
        <img
          src={src}
          alt={exercise.name}
          onError={() => setImgError(true)}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      )}

      {/* Placeholder when no image */}
      {showPlaceholder && (
        <div style={{
          width: '100%', height: '100%', display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', gap: 8,
          color: 'var(--text-muted)',
        }}>
          <span style={{ fontSize: isSmall ? 24 : 36 }}>🏋️</span>
          {!isSmall && (
            <span style={{ fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              No photo
            </span>
          )}
        </div>
      )}

      {/* Upload overlay — always accessible via bottom-right button */}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handleFile}
      />

      {!isSmall && (
        <div style={{
          position: 'absolute', bottom: 6, right: 6,
          display: 'flex', gap: 6,
        }}>
          {hasCustom && (
            <button
              onClick={handleRemoveCustom}
              style={{
                background: 'rgba(0,0,0,0.7)', border: '1px solid rgba(255,255,255,0.15)',
                borderRadius: 8, color: 'var(--danger)', fontSize: 12, padding: '4px 8px',
                cursor: 'pointer', backdropFilter: 'blur(4px)',
              }}
              aria-label="Remove custom photo"
            >
              Reset
            </button>
          )}
          <button
            onClick={() => fileRef.current.click()}
            disabled={uploading}
            style={{
              background: 'rgba(0,0,0,0.7)', border: '1px solid rgba(255,255,255,0.15)',
              borderRadius: 8, color: 'var(--accent)', fontSize: 12, padding: '4px 10px',
              cursor: 'pointer', backdropFilter: 'blur(4px)',
              display: 'flex', alignItems: 'center', gap: 5,
            }}
            aria-label="Upload custom photo"
          >
            {uploading ? '…' : '📷 Custom'}
          </button>
        </div>
      )}

      {loading && (
        <div style={{
          position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'var(--surface-2)',
        }}>
          <div style={{ width: 24, height: 24, border: '2px solid var(--border)', borderTopColor: 'var(--accent)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
        </div>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
