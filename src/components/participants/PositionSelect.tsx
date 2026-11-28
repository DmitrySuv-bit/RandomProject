import { resolveParticipantPositions, type Position } from '@/domain/positions'
import { useAppStore } from '@/stores/app-store'

interface PositionSelectProps {
  value: Position
  onChange: (position: Position) => void
  id?: string
  /** Имя для скринридера — у селекта нет видимой подписи */
  ariaLabel: string
}

/** Селект ранга с весами: активные встроенные + пользовательские (или God, если все ранги удалены) */
export function PositionSelect({ value, onChange, id, ariaLabel }: PositionSelectProps) {
  const settings = useAppStore((s) => s.settings)
  const positions = resolveParticipantPositions(settings, value)

  return (
    <select
      id={id}
      value={value}
      aria-label={ariaLabel}
      onChange={(event) => onChange(event.target.value as Position)}
      // Фиксированная ширина по самому длинному рангу — селекты ровные во всех строках
      className="w-72 max-w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
    >
      {positions.map((position) => (
        <option key={position.id} value={position.id}>
          {position.label} · {position.weight}
        </option>
      ))}
    </select>
  )
}
