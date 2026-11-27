import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Check, Dices } from 'lucide-react'
import { includedParticipants } from '@/domain/participants'
import { useAppStore } from '@/stores/app-store'
import { Button } from '@/components/ui/Button'
import { NumberField } from './NumberField'

/** Карточка «Команды»: количество, режим размера, сводка и названия команд */
export function TeamSettingsCard() {
  const totalCount = useAppStore((s) => s.participants.length)
  // Расчёт размеров — только по участникам с галочкой участия
  const participantsCount = useAppStore((s) => includedParticipants(s.participants).length)
  const settings = useAppStore((s) => s.settings)
  const setTeamCount = useAppStore((s) => s.setTeamCount)
  const setTeamName = useAppStore((s) => s.setTeamName)
  const generateTeamNames = useAppStore((s) => s.generateTeamNames)
  const setSizingMode = useAppStore((s) => s.setSizingMode)
  const setSizeLimits = useAppStore((s) => s.setSizeLimits)

  const { teamCount, teamNames, sizingMode, minSize, maxSize } = settings
  const excludedCount = totalCount - participantsCount

  const [spinKey, setSpinKey] = useState(0)
  const [highlightNames, setHighlightNames] = useState(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [])

  const handleGenerateNames = () => {
    setSpinKey((k) => k + 1)
    generateTeamNames()
    setHighlightNames(false)
    window.requestAnimationFrame(() => {
      setHighlightNames(true)
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      timerRef.current = window.setTimeout(() => {
        setHighlightNames(false)
        timerRef.current = null
      }, 750)
    })
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h3 className="text-base font-semibold">Команды</h3>

      <div className="mt-4 flex flex-wrap items-start gap-x-8 gap-y-4">
        <div className="text-sm">
          <span className="mb-1.5 block font-medium text-slate-500 dark:text-slate-400">
            Количество команд
          </span>
          <NumberField
            value={teamCount}
            onCommit={setTeamCount}
            min={1}
            max={50}
            ariaLabel="Количество команд"
          />
        </div>

        <div className="text-sm">
          <span className="mb-1.5 block font-medium text-slate-500 dark:text-slate-400">
            Размер команд
          </span>
          <div
            role="radiogroup"
            aria-label="Режим размера команд"
            className="inline-flex rounded-xl bg-slate-200/60 p-1 dark:bg-slate-800/60"
          >
            <button
              type="button"
              role="radio"
              aria-checked={sizingMode === 'even'}
              onClick={() => setSizingMode('even')}
              className={
                sizingMode === 'even'
                  ? 'rounded-lg bg-white px-3 py-1.5 font-medium text-slate-900 shadow-sm transition-all duration-150 dark:bg-slate-700 dark:text-white'
                  : 'rounded-lg px-3 py-1.5 font-medium text-slate-500 transition-all duration-150 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }
            >
              Поровну
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={sizingMode === 'limits'}
              onClick={() => setSizingMode('limits')}
              className={
                sizingMode === 'limits'
                  ? 'rounded-lg bg-white px-3 py-1.5 font-medium text-slate-900 shadow-sm transition-all duration-150 dark:bg-slate-700 dark:text-white'
                  : 'rounded-lg px-3 py-1.5 font-medium text-slate-500 transition-all duration-150 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }
            >
              Границы
            </button>
          </div>
        </div>
      </div>

      {sizingMode === 'limits' && (
        <div className="animate-pop-in mt-4 flex flex-wrap gap-6 text-sm">
          <label className="flex items-center gap-2">
            <span className="font-medium text-slate-500 dark:text-slate-400">Минимум в команде</span>
            <NumberField
              value={minSize}
              onCommit={(min) => setSizeLimits(min, maxSize)}
              min={1}
              max={99}
              ariaLabel="Минимум участников в команде"
            />
          </label>
          <label className="flex items-center gap-2">
            <span className="font-medium text-slate-500 dark:text-slate-400">Максимум в команде</span>
            <NumberField
              value={maxSize}
              onCommit={(max) => setSizeLimits(minSize, max)}
              min={1}
              max={99}
              ariaLabel="Максимум участников в команде"
            />
          </label>
        </div>
      )}

      {/* Частичный выбор поясняем отдельно; когда исключены все, это скажет сводка ниже */}
      {excludedCount > 0 && participantsCount > 0 && (
        <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
          В распределении участвуют {participantsCount} из {totalCount} — расчёт ниже только по
          ним, исключённые в команды не попадают.
        </p>
      )}

      <SizingSummary
        count={participantsCount}
        total={totalCount}
        teamCount={teamCount}
        sizingMode={sizingMode}
        minSize={minSize}
        maxSize={maxSize}
      />

      <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h4 className="text-sm font-semibold text-slate-600 dark:text-slate-300">
              Названия команд
            </h4>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Пустые поля получают случайное название при распределении; кнопка перегенерирует все
              названия сразу.
            </p>
          </div>
          <Button onClick={handleGenerateNames} disabled={teamCount === 0}>
            <Dices
              key={spinKey}
              aria-hidden="true"
              className={`size-4 ${spinKey > 0 ? 'animate-icon-spin' : ''}`}
            />
            Сгенерировать
          </Button>
        </div>

        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: teamCount }, (_, index) => (
            <label key={index} className="animate-pop-in flex items-center gap-2">
              <span className="w-6 shrink-0 text-right text-xs font-medium tabular-nums text-slate-400 dark:text-slate-500">
                {index + 1}.
              </span>
              <input
                type="text"
                value={teamNames[index] ?? ''}
                placeholder="случайное название"
                maxLength={60}
                aria-label={`Название команды ${index + 1}`}
                onChange={(event) => setTeamName(index, event.target.value)}
                className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 transition-colors placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:placeholder:text-slate-500 ${
                  highlightNames ? 'animate-row-highlight' : ''
                }`}
              />
            </label>
          ))}
        </div>
      </div>
    </section>
  )
}

interface SizingSummaryProps {
  /** Сколько участников участвует в распределении */
  count: number
  /** Сколько участников всего в списке */
  total: number
  teamCount: number
  sizingMode: 'even' | 'limits'
  minSize: number
  maxSize: number
}

function SizingSummary({ count, total, teamCount, sizingMode, minSize, maxSize }: SizingSummaryProps) {
  if (count === 0) {
    return total > 0 ? (
      <Warn>Все участники исключены из распределения — отметьте хотя бы одного на вкладке «Участники».</Warn>
    ) : (
      <p className="mt-4 text-sm text-slate-400 dark:text-slate-500">
        Добавьте участников — здесь появится расчёт по командам.
      </p>
    )
  }

  if (sizingMode === 'even') {
    if (teamCount > count) {
      return <Warn>Команд больше, чем участников: участников сейчас {count}.</Warn>
    }
    const base = Math.floor(count / teamCount)
    const big = count % teamCount
    return (
      <Ok>
        {big > 0
          ? `${teamCount} команд: ${big} по ${base + 1} и ${teamCount - big} по ${base} человек`
          : `${teamCount} команд по ${base} человек`}
      </Ok>
    )
  }

  const minTotal = teamCount * minSize
  const maxTotal = teamCount * maxSize
  if (count < minTotal) {
    return (
      <Warn>
        Не хватает участников: при {teamCount} командах и минимуме {minSize} нужно хотя бы {minTotal}{' '}
        (сейчас {count}).
      </Warn>
    )
  }
  if (count > maxTotal) {
    return (
      <Warn>
        Слишком много участников: при максимуме {maxSize} помещается {maxTotal} (сейчас {count}).
      </Warn>
    )
  }
  return (
    <Ok>
      {teamCount} команд по {minSize}–{maxSize} человек — участники помещаются (мест: {minTotal}–
      {maxTotal}).
    </Ok>
  )
}

function Ok({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-4 flex items-start gap-1.5 text-sm text-emerald-600 dark:text-emerald-400">
      <Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}

function Warn({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-4 flex items-start gap-1.5 text-sm text-amber-600 dark:text-amber-400">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}
