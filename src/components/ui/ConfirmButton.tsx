import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { Button } from './Button'

const AUTO_CANCEL_MS = 3000

interface ConfirmIconButtonProps {
  onConfirm: () => void
  icon: ReactNode
  title: string
  ariaLabel: string
  confirmAriaLabel?: string
  disabled?: boolean
}

/**
 * Кнопка-иконка удаления с подтверждением в два клика:
 * первый клик меняет иконку на галочку подтверждения (размер кнопки не меняется), второй удаляет.
 * Сбрасывается автоматически через 3 секунды, по Esc или при клике/фокусе вне кнопки.
 */
export function ConfirmIconButton({
  onConfirm,
  icon,
  title,
  ariaLabel,
  confirmAriaLabel,
  disabled = false,
}: ConfirmIconButtonProps) {
  const [confirming, setConfirming] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!confirming) return
    const timer = window.setTimeout(() => setConfirming(false), AUTO_CANCEL_MS)
    const handlePointerDown = (event: PointerEvent) => {
      if (buttonRef.current && !buttonRef.current.contains(event.target as Node)) {
        setConfirming(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setConfirming(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [confirming])

  return (
    <button
      ref={buttonRef}
      type="button"
      disabled={disabled}
      title={confirming ? 'Нажмите ещё раз для удаления' : title}
      aria-label={confirming ? (confirmAriaLabel ?? `Подтвердить: ${ariaLabel}`) : ariaLabel}
      onClick={() => {
        if (disabled) return
        if (!confirming) {
          setConfirming(true)
          return
        }
        setConfirming(false)
        onConfirm()
      }}
      onBlur={() => setConfirming(false)}
      className={
        confirming
          ? 'rounded-lg bg-rose-600 p-1.5 text-base leading-none text-white shadow-sm ring-2 ring-rose-500/40 transition-all duration-150 hover:bg-rose-500 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70'
          : 'rounded-lg p-1.5 text-base leading-none text-slate-400 transition-all duration-150 hover:bg-rose-100 hover:text-rose-600 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 disabled:hover:bg-transparent disabled:hover:text-slate-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-400 dark:disabled:hover:bg-transparent dark:disabled:hover:text-slate-400'
      }
    >
      {confirming ? <Check className="animate-pop-in size-4" aria-hidden="true" /> : icon}
    </button>
  )
}

interface ConfirmDangerButtonProps {
  onConfirm: () => void
  icon?: ReactNode
  label: string
  confirmLabel: string
}

/** Кнопка опасного действия с подтверждением в два клика (без системного window.confirm) */
export function ConfirmDangerButton({
  onConfirm,
  icon,
  label,
  confirmLabel,
}: ConfirmDangerButtonProps) {
  const [confirming, setConfirming] = useState(false)
  const containerRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!confirming) return
    const timer = window.setTimeout(() => setConfirming(false), AUTO_CANCEL_MS)
    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setConfirming(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setConfirming(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [confirming])

  return (
    <span ref={containerRef} className="inline-flex">
      <Button
        variant="danger"
        onClick={() => {
          if (!confirming) {
            setConfirming(true)
            return
          }
          setConfirming(false)
          onConfirm()
        }}
        onBlur={() => setConfirming(false)}
        className={confirming ? 'ring-2 ring-rose-500/50 ring-offset-2 dark:ring-offset-slate-900' : ''}
      >
        {confirming ? <Check className="size-4" aria-hidden="true" /> : icon}
        <span>{confirming ? confirmLabel : label}</span>
      </Button>
    </span>
  )
}
