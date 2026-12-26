import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

type MenuItemType = {
  label: string
  icon: ReactNode
  danger?: boolean
  onClick: () => void
}

type Props = {
  label: string
  items: MenuItemType[]
  children: ReactNode
  className?: string
}

const MENU_WIDTH = 190
const ITEM_HEIGHT = 40

export default function Menu({ label, items, children, className = 'icon-btn' }: Props) {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null)

  function openMenu() {
    const rect = buttonRef.current!.getBoundingClientRect()
    const height = items.length * ITEM_HEIGHT + 12
    const fitsBelow = rect.bottom + height + 8 < window.innerHeight

    setPosition({
      top: fitsBelow ? rect.bottom + 6 : rect.top - height - 6,
      left: Math.max(8, Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8)),
    })
  }

  function closeMenu() {
    setPosition(null)
    buttonRef.current?.focus()
  }

  function handleKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault()
      closeMenu()
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const buttons = [...e.currentTarget.querySelectorAll('button')]
      const index = buttons.findIndex((b) => b === document.activeElement)
      const next = e.key === 'ArrowDown' ? index + 1 : index - 1
      buttons.at(next % buttons.length)?.focus()
    }
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={position !== null}
        onClick={openMenu}
        className={className}
      >
        {children}
      </button>

      {position &&
        createPortal(
          <div className="fixed inset-0 z-50" onClick={closeMenu}>
            <div
              role="menu"
              aria-label={label}
              onKeyDown={handleKeyDown}
              style={{ ...position, width: MENU_WIDTH }}
              className="absolute rounded-2xl bg-surface p-1.5 shadow-float"
            >
              {items.map((item, index) => (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  autoFocus={index === 0}
                  onClick={item.onClick}
                  style={{ height: ITEM_HEIGHT }}
                  className={`flex w-full items-center gap-2.5 rounded-[10px] px-3 text-left hover:bg-hover ${
                    item.danger ? 'text-danger' : ''
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
