import { createPortal } from 'react-dom'

export default function BottomSheet({ children, onClose = null, contentStyle = undefined }) {
  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      className="bottom-sheet-overlay"
      onClick={onClose ? (e) => e.target === e.currentTarget && onClose() : undefined}
    >
      <div className="bottom-sheet" style={contentStyle}>
        <div className="bottom-sheet-handle" />
        {children}
      </div>
    </div>,
    document.body,
  )
}
