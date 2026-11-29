import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import {
  activeBuiltinPositions,
  isLabelTaken,
  type CustomPosition,
  type Position,
} from '@/domain/positions'
import { countPositionUsage } from '@/domain/rules'
import { useAppStore } from '@/stores/app-store'
import { Button } from '@/components/ui/Button'
import { ConfirmIconButton } from '@/components/ui/ConfirmButton'
import { PositionBadge } from '@/components/ui/PositionBadge'
import { NumberField } from './NumberField'

const DEFAULT_CUSTOM_WEIGHT = 3

/** Карточка «Веса рангов»: общий список встроенных и пользовательских рангов */
export function WeightsCard() {
  const settings = useAppStore((s) => s.settings)
  const { weights, customPositions, rules } = settings
  const participants = useAppStore((s) => s.participants)
  const setWeight = useAppStore((s) => s.setWeight)
  const removeBuiltinPosition = useAppStore((s) => s.removeBuiltinPosition)
  const addCustomPosition = useAppStore((s) => s.addCustomPosition)
  const setCustomPositionWeight = useAppStore((s) => s.setCustomPositionWeight)
  const removeCustomPosition = useAppStore((s) => s.removeCustomPosition)

  const [label, setLabel] = useState('')
  const [weight, setWeightDraft] = useState(DEFAULT_CUSTOM_WEIGHT)

  const trimmed = label.trim()
  const duplicate = trimmed !== '' && isLabelTaken(trimmed, settings)
  const canAdd = trimmed !== '' && !duplicate

  const handleAdd = () => {
    if (!canAdd) return
    addCustomPosition(trimmed, weight)
    setLabel('')
  }

  /** Все ранги одним списком: встроенные (по возрастанию веса), затем свои */
  const rows: PositionRowData[] = [
    ...activeBuiltinPositions(settings).map((position) => ({
      id: position.id,
      label: position.label,
      short: position.short,
      weight: weights[position.id],
      onWeight: (next: number) => setWeight(position.id, next),
      onRemove: () => removeBuiltinPosition(position.id),
    })),
    ...customPositions.map((position) => ({
      id: position.id,
      label: position.label,
      short: position.short,
      weight: position.weight,
      onWeight: (next: number) => setCustomPositionWeight(position.id, next),
      onRemove: () => removeCustomPosition(position.id),
    })),
  ]

  /** Кто использует ранг — для блокировки удаления. Считается той же функцией, что и в сторе */
  const usageOf = (id: Position): { count: number; used: boolean } => {
    const count = countPositionUsage(participants, rules, id)
    return { count, used: count > 0 }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h3 className="text-base font-semibold">Веса рангов</h3>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        По весам считается баланс команд: чем ближе суммы весов, тем ровнее команды. Свой ранг —
        например, «Тимлид» или «QA» — добавляется в общий список и доступен участникам, правилам и
        импорту CSV.
      </p>

      {rows.length > 0 ? (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {rows.map((row) => (
            <PositionRow
              key={row.id}
              {...row}
              customPositions={customPositions}
              usage={usageOf(row.id)}
            />
          ))}
        </div>
      ) : (
        <p className="mt-4 rounded-xl border border-dashed border-slate-200 px-3 py-3 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
          Все ранги удалены — добавьте нужные в форме ниже.
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={label}
          placeholder="Название ранга"
          aria-label="Название нового ранга"
          maxLength={30}
          onChange={(event) => setLabel(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') handleAdd()
          }}
          className="w-48 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:placeholder:text-slate-400"
        />
        <NumberField
          value={weight}
          onCommit={setWeightDraft}
          min={0}
          max={99}
          ariaLabel="Вес нового ранга"
          className="w-20"
        />
        <Button
          onClick={handleAdd}
          disabled={!canAdd}
          title={duplicate ? 'Такой ранг уже есть' : undefined}
        >
          <Plus className="size-4" aria-hidden="true" />
          Добавить
        </Button>
      </div>
    </section>
  )
}

/** Данные строки ранга; бейдж и занятость добавляет карточка при отрисовке */
interface PositionRowData {
  id: Position
  label: string
  short: string
  weight: number
  onWeight: (weight: number) => void
  onRemove: () => void
}

interface PositionRowProps extends PositionRowData {
  /** Пользовательские ранги — для палитры бейджа */
  customPositions: readonly CustomPosition[]
  usage: { count: number; used: boolean }
}

/** Строка ранга в общем списке: бейдж, название, вес и удаление — одинаковые для встроенных и своих */
function PositionRow({
  id,
  label,
  short,
  weight,
  customPositions,
  usage,
  onWeight,
  onRemove,
}: PositionRowProps) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-100 px-3 py-2 dark:border-slate-800">
      <PositionBadge
        position={id}
        short={short}
        title={label}
        customPositions={customPositions}
        size="md"
      />
      <span className="min-w-0 flex-1 truncate text-sm">{label}</span>
      <NumberField
        value={weight}
        onCommit={onWeight}
        min={0}
        max={99}
        ariaLabel={`Вес ранга ${label}`}
        className="w-20"
      />
      <ConfirmIconButton
        onConfirm={onRemove}
        disabled={usage.used}
        title={
          usage.used
            ? `Нельзя удалить: используется (${usage.count}) — сначала снимите ранг с участников и правил`
            : 'Удалить ранг'
        }
        ariaLabel={`Удалить ранг ${label}`}
        icon={<Trash2 className="size-4" aria-hidden="true" />}
      />
    </div>
  )
}
