import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from '../state/preferencesState'

export interface ContextMenuItem {
  label: string
  onSelect: () => void
  disabled?: boolean
  danger?: boolean
}

interface ContextMenuProps {
  x: number
  y: number
  items: ContextMenuItem[]
  onClose: () => void
}

/**
 * Small desktop context menu. It is dismissed by Escape, an outside click,
 * scrolling, or resizing, and focuses its first available item on open.
 */
export function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
  const { t } = useTranslation()
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const first = menuRef.current?.querySelector<HTMLButtonElement>('button:not([disabled])')
    first?.focus({ preventScroll: true })

    const closeOnOutside = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        onClose()
      }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
        return
      }
      const buttons = Array.from(
        menuRef.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') ?? []
      )
      if (buttons.length === 0) {
        return
      }
      event.preventDefault()
      const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
      const step = event.key === 'ArrowDown' ? 1 : -1
      const next = (current + step + buttons.length) % buttons.length
      buttons[next]?.focus()
    }
    document.addEventListener('mousedown', closeOnOutside, true)
    document.addEventListener('keydown', closeOnEscape)
    window.addEventListener('scroll', onClose, true)
    window.addEventListener('resize', onClose)
    return () => {
      document.removeEventListener('mousedown', closeOnOutside, true)
      document.removeEventListener('keydown', closeOnEscape)
      window.removeEventListener('scroll', onClose, true)
      window.removeEventListener('resize', onClose)
    }
  }, [onClose])

  const width = 216
  const height = items.length * 34 + 12
  const isRtl = document.documentElement.dir === 'rtl'
  const maxLeft = Math.max(8, window.innerWidth - width - 8)
  const left = isRtl ? Math.min(Math.max(8, x - width), maxLeft) : Math.min(x, maxLeft)
  const top = Math.min(y, window.innerHeight - height - 8)

  return createPortal(
    <div
      ref={menuRef}
      className="context-menu"
      role="menu"
      aria-label={t('downloads.actionsAria')}
      style={{ left: Math.max(8, left), top: Math.max(8, top) }}
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          className={item.danger ? 'context-menu-item danger' : 'context-menu-item'}
          disabled={item.disabled}
          onClick={() => {
            item.onSelect()
            onClose()
          }}
        >
          {item.label}
        </button>
      ))}
    </div>,
    document.body
  )
}
