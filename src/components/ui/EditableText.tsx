import { useState, type FocusEvent, type KeyboardEvent } from 'react'
import { Pencil } from 'lucide-react'

interface EditableTextProps {
  value: string
  /**
   * Сохранение нового значения (не передан — текст статичный).
   * Пустой ввод и ввод без изменений не сохраняются — редактирование просто закрывается.
   */
  onCommit?: (next: string) => void
  /** Подсказка на кнопке — заодно сигнал, что текст можно изменить */
  title?: string
  /** Подпись поля ввода для скринридера */
  inputLabel: string
  /** Что показать вместо пустого значения (в поле ввода — подсказкой) */
  fallback?: string
  maxLength?: number
  /** Выделять весь текст при входе в редактирование — удобно сразу заменить целиком */
  selectAllOnFocus?: boolean
  /** Дополнительные классы кнопки (типографика контекста) */
  buttonClassName?: string
  /** Дополнительные классы поля ввода */
  inputClassName?: string
}

const BUTTON_BASE =
  'group flex w-full min-w-0 items-center gap-1.5 rounded-sm text-left hover:underline hover:decoration-dotted hover:decoration-slate-400 hover:underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:hover:decoration-slate-500'
const INPUT_BASE =
  'block w-full min-w-0 rounded-md border border-indigo-400 bg-white px-2 py-0.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-indigo-500 dark:bg-slate-900 dark:text-white'

/** Текст с inline-редактированием: клик → ввод → Enter или потеря фокуса сохраняет, Esc отменяет */
export function EditableText({
  value,
  onCommit,
  title,
  inputLabel,
  fallback = '',
  maxLength = 100,
  selectAllOnFocus = false,
  buttonClassName = '',
  inputClassName = '',
}: EditableTextProps) {
  const [editing, setEditing] = useState(false)

  /** Пустой ввод или ввод без изменений — просто закрыть редактирование */
  const commit = (event: FocusEvent<HTMLInputElement>) => {
    setEditing(false)
    const next = event.currentTarget.value.trim()
    if (onCommit && next && next !== value) onCommit(next)
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={onCommit ? () => setEditing(true) : undefined}
        title={onCommit ? title : undefined}
        className={BUTTON_BASE}
      >
        <span className={`min-w-0 ${buttonClassName}`}>{value || fallback}</span>
        {onCommit && (
          <Pencil
            aria-hidden="true"
            className="size-3 shrink-0 text-slate-400 opacity-0 transition-opacity group-hover:opacity-75 group-focus-visible:opacity-75 dark:text-slate-500"
          />
        )}
      </button>
    )
  }

  return (
    <input
      autoFocus
      type="text"
      defaultValue={value}
      placeholder={fallback || undefined}
      maxLength={maxLength}
      aria-label={inputLabel}
      onBlur={commit}
      onFocus={(event) => {
        if (selectAllOnFocus) event.currentTarget.select()
      }}
      onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key !== 'Enter' && event.key !== 'Escape') return
        // Escape: возвращаем старое значение — blur с ним ничего не изменит
        if (event.key === 'Escape') event.currentTarget.value = value
        event.currentTarget.blur()
      }}
      className={`${INPUT_BASE} ${inputClassName}`}
    />
  )
}
