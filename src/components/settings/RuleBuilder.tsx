import { useMemo, useState, type FormEvent } from 'react'
import {
  BarChart3,
  Plus,
  Unlink,
  Users,
  Anchor,
  GraduationCap,
  ChartNoAxesColumnIncreasing,
  X,
  type LucideIcon,
} from 'lucide-react'
import { resolvePositions, type Position } from '@/domain/positions'
import type { RuleInput, RulePriority } from '@/domain/types'
import { useAppStore } from '@/stores/app-store'
import { Button } from '@/components/ui/Button'
import { useRovingRadio } from '@/components/ui/useRovingRadio'

type RuleMode = 'together' | 'separate' | 'level-cap' | 'level-min' | 'pin' | 'mentor'

const MODES: ReadonlyArray<{ id: RuleMode; label: string; Icon: LucideIcon }> = [
  { id: 'together', label: 'Вместе', Icon: Users },
  { id: 'separate', label: 'Раздельно', Icon: Unlink },
  { id: 'level-cap', label: 'Лимит ранга', Icon: BarChart3 },
  { id: 'level-min', label: 'Минимум ранга', Icon: ChartNoAxesColumnIncreasing },
  { id: 'pin', label: 'Закрепить', Icon: Anchor },
  { id: 'mentor', label: 'Наставник', Icon: GraduationCap },
]

/** Приоритет создаваемого правила; `hint` — подсказка на кнопке переключателя */
const PRIORITIES: ReadonlyArray<{ id: RulePriority; label: string; hint: string }> = [
  {
    id: 'strict',
    label: 'Строго',
    hint: 'Строгое правило выполняется всегда, даже в ущерб балансу весов и размеру команд',
  },
  {
    id: 'soft',
    label: 'Желательно',
    hint: 'Желательное правило выполняется, только если не мешает строгим; иначе нарушается и в отчёте подсвечивается жёлтым',
  },
]

const INPUT_CLASS =
  'rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'

/** Селект выбора нескольких рангов (лимит/минимум) */
function PositionsMultiSelect({
  positions,
  value,
  onChange,
  ariaLabel,
}: {
  positions: readonly { id: Position; label: string }[]
  value: readonly Position[]
  onChange: (next: Position[]) => void
  ariaLabel: string
}) {
  const toggle = (id: Position) => {
    onChange(value.includes(id) ? value.filter((p) => p !== id) : [...value, id])
  }
  return (
    <div role="group" aria-label={ariaLabel} className="flex flex-wrap gap-1.5">
      {positions.map((position) => {
        const active = value.includes(position.id)
        return (
          <button
            key={position.id}
            type="button"
            aria-pressed={active}
            onClick={() => toggle(position.id)}
            className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
              active
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            {position.label}
          </button>
        )
      })}
    </div>
  )
}

/** Конструктор правил: пары/группы «вместе»/«раздельно», лимиты и минимумы рангов, закрепление, наставничество */
export function RuleBuilder() {
  const participants = useAppStore((s) => s.participants)
  const settings = useAppStore((s) => s.settings)
  const addRule = useAppStore((s) => s.addRule)

  const [mode, setMode] = useState<RuleMode>('together')
  const [error, setError] = useState<string | null>(null)

  /* Приоритет создаваемого правила: по умолчанию строгое */
  const [priority, setPriority] = useState<RulePriority>('strict')

  /* Вместе / Раздельно: список участников (2 и больше) */
  const [memberIds, setMemberIds] = useState<string[]>([])

  /* Лимит / Минимум ранга */
  const [capPositions, setCapPositions] = useState<Position[]>([])
  const [limitValue, setLimitValue] = useState(1)

  /* Закрепление */
  const [pinParticipant, setPinParticipant] = useState('')
  const [pinTeam, setPinTeam] = useState(0)

  /* Наставничество */
  const [juniorPosition, setJuniorPosition] = useState<Position | ''>('')
  const [mentorPosition, setMentorPosition] = useState<Position | ''>('')

  const availablePositions = resolvePositions(settings)
  const firstPosition = availablePositions[0]?.id

  const enoughParticipants = participants.length >= 2
  const teamCount = settings.teamCount

  const toggleMember = (id: string) => {
    setError(null)
    setMemberIds((prev) => (prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]))
  }

  const effectiveLimitPositions = useMemo(
    () => (capPositions.length > 0 ? capPositions : firstPosition ? [firstPosition] : []),
    [capPositions, firstPosition],
  )

  const byId = useMemo(() => new Map(participants.map((p) => [p.id, p])), [participants])
  /** Ещё не выбранные — их показывает выпадающий список */
  const remainingParticipants = useMemo(
    () => participants.filter((p) => !memberIds.includes(p.id)),
    [participants, memberIds],
  )

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    let input: RuleInput | null = null

    switch (mode) {
      case 'together':
      case 'separate': {
        if (memberIds.length < 2) {
          setError('Выберите минимум двух участников')
          return
        }
        input =
          memberIds.length === 2
            ? { type: mode, a: memberIds[0]!, b: memberIds[1]! }
            : { type: mode === 'together' ? 'group-together' : 'group-separate', memberIds }
        break
      }
      case 'level-cap':
      case 'level-min': {
        if (effectiveLimitPositions.length === 0) return
        input =
          mode === 'level-cap'
            ? {
                type: 'level-cap',
                position: effectiveLimitPositions[0]!,
                positions: effectiveLimitPositions,
                maxPerTeam: limitValue,
              }
            : {
                type: 'level-min',
                position: effectiveLimitPositions[0]!,
                positions: effectiveLimitPositions,
                minPerTeam: limitValue,
              }
        break
      }
      case 'pin': {
        if (!pinParticipant) {
          setError('Выберите участника')
          return
        }
        input = { type: 'pin', participantId: pinParticipant, teamIndex: pinTeam }
        break
      }
      case 'mentor': {
        if (!juniorPosition || !mentorPosition) {
          setError('Выберите оба ранга')
          return
        }
        if (juniorPosition === mentorPosition) {
          setError('Ранги должны различаться')
          return
        }
        input = { type: 'mentor', juniorPosition, mentorPosition }
        break
      }
    }

    if (!input) return
    // Строгое — значение по умолчанию, в правиле оно не хранится
    if (priority === 'soft') input = { ...input, priority: 'soft' }
    if (!addRule(input)) {
      setError('Такое правило уже есть')
      return
    }
    setError(null)
    setMemberIds([])
  }

  const switchMode = (next: RuleMode) => {
    setMode(next)
    setError(null)
  }

  // Стрелки переключают тип и приоритет правила, как в настоящей группе радиокнопок
  const modeKeyDown = useRovingRadio((index) => {
    const next = MODES[index]
    if (next) switchMode(next.id)
  })
  const priorityKeyDown = useRovingRadio((index) => {
    const next = PRIORITIES[index]
    if (next) setPriority(next.id)
  })

  const needsParticipants = mode === 'together' || mode === 'separate'
  const needsPositions = mode === 'level-cap' || mode === 'level-min' || mode === 'mentor'
  const canSubmit =
    (needsParticipants && enoughParticipants) ||
    (needsPositions && availablePositions.length > 0) ||
    mode === 'pin'

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div
        role="radiogroup"
        aria-label="Тип правила"
        onKeyDown={modeKeyDown}
        className="inline-flex flex-wrap rounded-xl bg-slate-200/60 p-1 dark:bg-slate-800/60"
      >
        {MODES.map(({ id, label, Icon }) => {
          const active = mode === id
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              tabIndex={active ? 0 : -1}
              onClick={() => switchMode(id)}
              className={
                mode === id
                  ? 'inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-slate-900 shadow-sm transition-all duration-150 dark:bg-slate-700 dark:text-white'
                  : 'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-slate-500 transition-all duration-150 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }
            >
              <Icon className="size-3.5 shrink-0" aria-hidden="true" />
              {label}
            </button>
          )
        })}
      </div>

      {needsParticipants && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <select
              value=""
              aria-label="Добавить участника в правило"
              disabled={!enoughParticipants || remainingParticipants.length === 0}
              onChange={(event) => {
                if (event.target.value) toggleMember(event.target.value)
              }}
              className={`min-w-56 ${INPUT_CLASS}`}
            >
              <option value="">
                {!enoughParticipants
                  ? 'Нужно минимум 2 участника'
                  : remainingParticipants.length === 0
                    ? 'Все участники уже выбраны'
                    : 'Выберите участника…'}
              </option>
              {remainingParticipants.map((participant) => (
                <option key={participant.id} value={participant.id}>
                  {participant.fullName}
                  {/* снятый с галочки участия не попадёт в команды — предупредим прямо в списке */}
                  {participant.included ? '' : ' (не участвует)'}
                </option>
              ))}
            </select>
            <span className="text-slate-500 dark:text-slate-400">
              {mode === 'together' ? '— все в одной команде' : '— каждый в отдельной команде'}
              {memberIds.length > 0 && (
                <span className="ml-1 font-medium tabular-nums text-slate-700 dark:text-slate-200">
                  · {memberIds.length}
                </span>
              )}
            </span>
          </div>

          {/* Выбранные — чипами в порядке выбора; крестик убирает из правила */}
          {memberIds.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {memberIds.map((id) => {
                const participant = byId.get(id)
                if (!participant) return null
                return (
                  <span
                    key={id}
                    className="animate-pop-in inline-flex items-center gap-1 rounded-full border border-indigo-500 bg-indigo-600 py-1 pl-2.5 pr-1 text-xs font-medium text-white"
                  >
                    {participant.fullName}
                    {!participant.included && <span className="opacity-60"> · не участвует</span>}
                    <button
                      type="button"
                      onClick={() => toggleMember(id)}
                      aria-label={`Убрать ${participant.fullName} из правила`}
                      className="rounded-full p-0.5 transition-colors duration-150 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                    >
                      <X className="size-3" aria-hidden="true" />
                    </button>
                  </span>
                )
              })}
            </div>
          )}
        </div>
      )}

      {mode === 'level-cap' && (
        <div className="space-y-2 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-500 dark:text-slate-400">Не больше</span>
            <input
              type="number"
              min={1}
              max={99}
              value={limitValue}
              aria-label="Максимум в команде"
              onChange={(event) => {
                const parsed = Number.parseInt(event.target.value, 10)
                setLimitValue(Number.isNaN(parsed) ? 1 : Math.min(99, Math.max(1, parsed)))
              }}
              className="w-20 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            />
            <span className="text-slate-500 dark:text-slate-400">в одной команде</span>
          </div>
          <PositionsMultiSelect
            positions={availablePositions}
            value={capPositions}
            onChange={(next) => {
              setCapPositions(next)
              setError(null)
            }}
            ariaLabel="Ранги лимита"
          />
        </div>
      )}

      {mode === 'level-min' && (
        <div className="space-y-2 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-500 dark:text-slate-400">Минимум</span>
            <input
              type="number"
              min={1}
              max={99}
              value={limitValue}
              aria-label="Минимум в команде"
              onChange={(event) => {
                const parsed = Number.parseInt(event.target.value, 10)
                setLimitValue(Number.isNaN(parsed) ? 1 : Math.min(99, Math.max(1, parsed)))
              }}
              className="w-20 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            />
            <span className="text-slate-500 dark:text-slate-400">в каждой команде</span>
          </div>
          <PositionsMultiSelect
            positions={availablePositions}
            value={capPositions}
            onChange={(next) => {
              setCapPositions(next)
              setError(null)
            }}
            ariaLabel="Ранги минимума"
          />
        </div>
      )}

      {mode === 'pin' && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <select
            value={pinParticipant}
            onChange={(event) => {
              setPinParticipant(event.target.value)
              setError(null)
            }}
            aria-label="Закрепляемый участник"
            disabled={participants.length === 0}
            className={`min-w-48 ${INPUT_CLASS}`}
          >
            <option value="">Выберите участника</option>
            {participants.map((participant) => (
              <option key={participant.id} value={participant.id}>
                {participant.fullName}
                {!participant.included ? ' (не участвует)' : ''}
              </option>
            ))}
          </select>
          <span className="text-slate-500 dark:text-slate-400">в команде</span>
          <select
            value={pinTeam}
            onChange={(event) => setPinTeam(Number(event.target.value))}
            aria-label="Команда закрепления"
            className={INPUT_CLASS}
          >
            {Array.from({ length: teamCount }, (_, index) => (
              <option key={index} value={index}>
                {settings.teamNames[index]?.trim() || `Команда ${index + 1}`}
              </option>
            ))}
          </select>
        </div>
      )}

      {mode === 'mentor' && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-slate-500 dark:text-slate-400">Если в команде есть</span>
          <select
            value={juniorPosition}
            onChange={(event) => {
              setJuniorPosition(event.target.value as Position | '')
              setError(null)
            }}
            aria-label="Ранг подопечного"
            className={INPUT_CLASS}
          >
            <option value="">Ранг</option>
            {availablePositions.map((position) => (
              <option key={position.id} value={position.id}>
                {position.label}
              </option>
            ))}
          </select>
          <span className="text-slate-500 dark:text-slate-400">— должен быть</span>
          <select
            value={mentorPosition}
            onChange={(event) => {
              setMentorPosition(event.target.value as Position | '')
              setError(null)
            }}
            aria-label="Ранг наставника"
            className={INPUT_CLASS}
          >
            <option value="">Ранг</option>
            {availablePositions.map((position) => (
              <option key={position.id} value={position.id}>
                {position.label}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex min-h-8 flex-wrap items-center gap-3">
        {/* Приоритет создаваемого правила; у добавленного меняется кнопкой в списке */}
        <div
          role="radiogroup"
          aria-label="Приоритет правила"
          onKeyDown={priorityKeyDown}
          className="inline-flex rounded-xl bg-slate-200/60 p-1 dark:bg-slate-800/60"
        >
          {PRIORITIES.map(({ id, label, hint }) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={priority === id}
              tabIndex={priority === id ? 0 : -1}
              title={hint}
              onClick={() => setPriority(id)}
              className={
                priority === id
                  ? 'rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-slate-900 shadow-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/70 dark:bg-slate-700 dark:text-white'
                  : 'rounded-lg px-3 py-1.5 text-sm font-medium text-slate-500 transition-all duration-150 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/70 dark:text-slate-400 dark:hover:text-white'
              }
            >
              {label}
            </button>
          ))}
        </div>
        <Button variant="primary" type="submit" disabled={!canSubmit}>
          <Plus className="size-4" aria-hidden="true" />
          Добавить правило
        </Button>
        {error && (
          <p role="alert" className="animate-pop-in text-sm text-rose-700 dark:text-rose-400">
            {error}
          </p>
        )}
        {needsPositions && availablePositions.length === 0 && (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Нет доступных рангов — добавьте или восстановите их в блоке «Веса рангов» выше.
          </p>
        )}
        {needsParticipants && !enoughParticipants && (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Нужно минимум 2 участника — добавьте их на вкладке «Участники».
          </p>
        )}
        {mode === 'pin' && participants.length === 0 && (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Добавьте участника на вкладке «Участники», чтобы закрепить его за командой.
          </p>
        )}
      </div>
      <p className="text-sm text-slate-500 dark:text-slate-400">
        <span className="font-medium text-slate-700 dark:text-slate-200">Строгое</span> правило
        выполняется всегда, даже в ущерб балансу весов и размеру команд.
        <br />
        <span className="font-medium text-slate-700 dark:text-slate-200">Желательное</span> — только
        если оно не мешает строгим; иначе нарушается и в отчёте подсвечивается жёлтым.
      </p>
    </form>
  )
}
