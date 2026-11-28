import { useEffect, useEffectEvent } from 'react'
import { Undo2, X } from 'lucide-react'

const AUTO_DISMISS_MS = 7000

interface UndoBannerProps {
  /** Что сделано, например «Прозвища обновлены» */
  message: string
  onUndo: () => void
  onClose: () => void
}

/**
 * Строка статуса с кнопкой «Отменить» для массовых действий, которые
 * перезаписывают вручную введённое (прозвища, названия команд).
 * Исчезает сама через несколько секунд.
 */
export function UndoBanner({ message, onUndo, onClose }: UndoBannerProps) {
  // Таймер живёт один на всё время показа: новая onClose из родителя его не перезапускает
  const dismiss = useEffectEvent(onClose)

  useEffect(() => {
    const timer = window.setTimeout(dismiss, AUTO_DISMISS_MS)
    return () => window.clearTimeout(timer)
  }, [])

  return (
    <div
      role="status"
      className="animate-pop-in flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-800 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-200"
    >
      <span className="font-medium">{message}</span>
      <span className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => {
            onUndo()
            onClose()
          }}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold text-sky-700 transition-colors duration-150 hover:bg-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-sky-300 dark:hover:bg-sky-500/20"
        >
          <Undo2 className="size-4" aria-hidden="true" />
          Отменить
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть"
          className="rounded-lg p-1 opacity-60 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </span>
    </div>
  )
}
