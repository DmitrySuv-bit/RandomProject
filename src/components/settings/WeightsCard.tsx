import { useState } from 'react'
import { Plus, RotateCcw, Trash2 } from 'lucide-react'
import {
  POSITIONS,
  activeBuiltinPositions,
  isLabelTaken,
  type CustomPosition,
} from '@/domain/positions'
import { countPositionUsage } from '@/domain/rules'
import { useAppStore } from '@/stores/app-store'
import { Button } from '@/components/ui/Button'
import { ConfirmIconButton } from '@/components/ui/ConfirmButton'
import { PositionBadge } from '@/components/ui/PositionBadge'
import { NumberField } from './NumberField'

const DEFAULT_CUSTOM_WEIGHT = 3

/** Карточка «Веса рангов»: встроенные + пользовательские ранги */
export function WeightsCard() {
  const settings = useAppStore((s) => s.settings)
  const { weights, removedBuiltinPositions, customPositions, rules } = settings
  const participants = useAppStore((s) => s.participants)
  const setWeight = useAppStore((s) => s.setWeight)
  const removeBuiltinPosition = useAppStore((s) => s.removeBuiltinPosition)
  const resetDefaultPositions = useAppStore((s) => s.resetDefaultPositions)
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

  const activeBuiltins = activeBuiltinPositions(settings)
  const isDefault =
    (removedBuiltinPositions ?? []).length === 0 &&
    POSITIONS.every((p) => weights[p.id] === p.defaultWeight)

  /** Кто использует ранг — для блокировки удаления. Считается той же функцией, что и в сторе */
  const usageOf = (id: string): { count: number; used: boolean } => {
    const count = countPositionUsage(participants, rules, id)
    return { count, used: count > 0 }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-base font-semibold">Веса рангов</h3>
        <Button
          variant="ghost"
          onClick={resetDefaultPositions}
          disabled={isDefault}
          className="ml-auto"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          По умолчанию (1–5)
        </Button>
      </div>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        По весам считается баланс команд: чем ближе суммы весов, тем ровнее команды.
      </p>

      {activeBuiltins.length > 0 ? (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {activeBuiltins.map((position) => {
            const usage = usageOf(position.id)
            return (
              <div
                key={position.id}
                className="flex items-center gap-3 rounded-xl border border-slate-100 px-3 py-2 dark:border-slate-800"
              >
                <PositionBadge
                  position={position.id}
                  short={position.short}
                  title={position.label}
                  size="md"
                />
                <span className="min-w-0 flex-1 truncate text-sm">{position.label}</span>
                <NumberField
                  value={weights[position.id]}
                  onCommit={(next) => setWeight(position.id, next)}
                  min={0}
                  max={99}
                  ariaLabel={`Вес ранга ${position.label}`}
                  className="w-20"
                />
                <ConfirmIconButton
                  onConfirm={() => removeBuiltinPosition(position.id)}
                  disabled={usage.used}
                  title={
                    usage.used
                      ? `Нельзя удалить: используется (${usage.count}) — сначала снимите ранг с участников и правил`
                      : 'Удалить ранг'
                  }
                  ariaLabel={`Удалить ранг ${position.label}`}
                  icon={<Trash2 className="size-4" aria-hidden="true" />}
                />
              </div>
            )
          })}
        </div>
      ) : (
        <p className="mt-4 rounded-xl border border-dashed border-slate-200 px-3 py-3 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
          Дефолтные ранги удалены — при необходимости их можно вернуть кнопкой «По умолчанию (1–5)».
        </p>
      )}

      <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
        <h4 className="text-sm font-semibold text-slate-600 dark:text-slate-300">Свои ранги</h4>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Например, «Тимлид» или «QA» — свой ранг со своим весом, доступен участникам, правилам и
          импорту CSV.
        </p>

        {customPositions.length > 0 && (
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {customPositions.map((position) => {
              const usage = usageOf(position.id)
              return (
                <CustomPositionRow
                  key={position.id}
                  position={position}
                  customPositions={customPositions}
                  usage={usage}
                  onWeight={(next) => setCustomPositionWeight(position.id, next)}
                  onRemove={() => removeCustomPosition(position.id)}
                />
              )
            })}
          </div>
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
      </div>
    </section>
  )
}

interface CustomPositionRowProps {
  position: CustomPosition
  customPositions: readonly CustomPosition[]
  usage: { count: number; used: boolean }
  onWeight: (weight: number) => void
  onRemove: () => void
}

function CustomPositionRow({
  position,
  customPositions,
  usage,
  onWeight,
  onRemove,
}: CustomPositionRowProps) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-indigo-100 bg-indigo-50/40 px-3 py-2 dark:border-indigo-500/20 dark:bg-indigo-500/5">
      <PositionBadge
        position={position.id}
        short={position.short}
        title={position.label}
        customPositions={customPositions}
        size="md"
      />
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{position.label}</span>
      <NumberField
        value={position.weight}
        onCommit={onWeight}
        min={0}
        max={99}
        ariaLabel={`Вес ранга ${position.label}`}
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
        ariaLabel={`Удалить ранг ${position.label}`}
        icon={<Trash2 className="size-4" aria-hidden="true" />}
      />
    </div>
  )
}
