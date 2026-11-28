import { useState } from 'react'
import { AlertTriangle, Check, RefreshCw } from 'lucide-react'
import { includedParticipants } from '@/domain/participants'
import { HUMAN_FORMS_AFTER_PO, PERSON_FORMS, TEAM_FORMS, pluralRu } from '@/domain/plural'
import { useAppStore } from '@/stores/app-store'
import { Button } from '@/components/ui/Button'
import { UndoBanner } from '@/components/ui/UndoBanner'
import { NumberField } from './NumberField'
import { useRovingRadio } from '@/components/ui/useRovingRadio'

/** Карточка «Команды»: количество, режим размера, перегенерация названий и сводка */
export function TeamSettingsCard() {
  const totalCount = useAppStore((s) => s.participants.length)
  // Расчёт размеров — только по участникам с галочкой участия
  const participantsCount = useAppStore((s) => includedParticipants(s.participants).length)
  const settings = useAppStore((s) => s.settings)
  // Названия есть только у готового результата — без него «Изменить названия» нечего
  const hasResult = useAppStore((s) => s.result !== null)
  const setTeamCount = useAppStore((s) => s.setTeamCount)
  const setSizingMode = useAppStore((s) => s.setSizingMode)
  const setSizeLimits = useAppStore((s) => s.setSizeLimits)
  const generateTeamNames = useAppStore((s) => s.generateTeamNames)
  const restoreTeamNames = useAppStore((s) => s.restoreTeamNames)

  const { teamCount, sizingMode, minSize, maxSize } = settings
  const excludedCount = totalCount - participantsCount

  const [namesSpinKey, setNamesSpinKey] = useState(0)
  /** Названия до «Изменить названия» — для отмены: среди них могут быть введённые вручную */
  const [namesUndo, setNamesUndo] = useState<{ teamNames: string[]; resultNames: string[] } | null>(
    null,
  )

  const handleGenerateNames = () => {
    // стор на момент клика, а не из последней отрисовки: снимок для отмены должен быть точным
    const current = useAppStore.getState()
    if (!current.result) return
    setNamesSpinKey((k) => k + 1)
    setNamesUndo({
      teamNames: [...current.settings.teamNames],
      resultNames: current.result.teams.map((t) => t.name),
    })
    generateTeamNames()
  }

  const sizingKeyDown = useRovingRadio((index) => setSizingMode(index === 0 ? 'even' : 'limits'))
  const radioClass = (active: boolean): string =>
    active
      ? 'rounded-lg bg-white px-3 py-1.5 font-medium text-slate-900 shadow-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/70 dark:bg-slate-700 dark:text-white'
      : 'rounded-lg px-3 py-1.5 font-medium text-slate-500 transition-all duration-150 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/70 dark:text-slate-400 dark:hover:text-white'

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-base font-semibold">Команды</h3>
        <Button
          variant="ghost"
          className="ml-auto"
          onClick={handleGenerateNames}
          disabled={!hasResult}
          title={
            hasResult
              ? 'Перегенерировать все названия команд (включая заданные вручную). Действие можно отменить'
              : 'Команды ещё не распределены — нажмите «Распределить» на вкладке «Результат»'
          }
        >
          <RefreshCw
            key={namesSpinKey}
            aria-hidden="true"
            className={`size-3.5 ${namesSpinKey > 0 ? 'animate-icon-spin' : ''}`}
          />
          Изменить названия команд
        </Button>
      </div>

      {namesUndo && (
        <div className="mt-4">
          <UndoBanner
            message="Названия команд изменены"
            onUndo={() => restoreTeamNames(namesUndo.teamNames, namesUndo.resultNames)}
            onClose={() => setNamesUndo(null)}
          />
        </div>
      )}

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
          <span
            id="sizing-mode-label"
            className="mb-1.5 block font-medium text-slate-500 dark:text-slate-400"
          >
            Размер команд
          </span>
          <div
            role="radiogroup"
            aria-labelledby="sizing-mode-label"
            onKeyDown={sizingKeyDown}
            className="inline-flex rounded-xl bg-slate-200/60 p-1 dark:bg-slate-800/60"
          >
            <button
              type="button"
              role="radio"
              aria-checked={sizingMode === 'even'}
              tabIndex={sizingMode === 'even' ? 0 : -1}
              onClick={() => setSizingMode('even')}
              className={radioClass(sizingMode === 'even')}
            >
              Поровну
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={sizingMode === 'limits'}
              tabIndex={sizingMode === 'limits' ? 0 : -1}
              onClick={() => setSizingMode('limits')}
              className={radioClass(sizingMode === 'limits')}
            >
              Границы
            </button>
          </div>
        </div>
      </div>

      {sizingMode === 'limits' && (
        <div className="animate-pop-in mt-4 flex flex-wrap gap-6 text-sm">
          <label className="flex items-center gap-2">
            <span className="font-medium text-slate-500 dark:text-slate-400">
              Минимум в команде
            </span>
            <NumberField
              value={minSize}
              onCommit={(min) => setSizeLimits(min, maxSize)}
              min={1}
              max={99}
              ariaLabel="Минимум участников в команде"
            />
          </label>
          <label className="flex items-center gap-2">
            <span className="font-medium text-slate-500 dark:text-slate-400">
              Максимум в команде
            </span>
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
          В распределении участвуют {participantsCount} из {totalCount} — расчёт ниже только по ним,
          исключённые в команды не попадают.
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

      {/* Полей названий здесь больше нет: команды зовутся случайно, а переименовать их можно на «Результате» */}
      <p className="mt-5 border-t border-slate-100 pt-4 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
        Названия команд выпадают случайно при распределении; переименовать отдельную команду можно
        на вкладке «Результат».
      </p>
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

function SizingSummary({
  count,
  total,
  teamCount,
  sizingMode,
  minSize,
  maxSize,
}: SizingSummaryProps) {
  /** «5 человек», «2 человека», «1 человек» */
  const people = (n: number): string => `${n} ${pluralRu(n, PERSON_FORMS)}`
  /** «по 5 человек», «по 2 человека», «по 1 человеку» */
  const peopleEach = (n: number): string => `${n} ${pluralRu(n, HUMAN_FORMS_AFTER_PO)}`
  const teams = `${teamCount} ${pluralRu(teamCount, TEAM_FORMS)}`

  if (count === 0) {
    return total > 0 ? (
      <Warn>
        Все участники исключены из распределения — отметьте хотя бы одного на вкладке «Участники».
      </Warn>
    ) : (
      <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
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
          ? `${teams} — ${big} по ${peopleEach(base + 1)} и ${teamCount - big} по ${peopleEach(base)}`
          : `${teams} по ${peopleEach(base)}`}
      </Ok>
    )
  }

  const minTotal = teamCount * minSize
  const maxTotal = teamCount * maxSize
  if (count < minTotal) {
    return (
      <Warn>
        Не хватает участников: при {teams} и минимуме {minSize} нужно хотя бы {people(minTotal)}{' '}
        (сейчас {count}).
      </Warn>
    )
  }
  if (count > maxTotal) {
    return (
      <Warn>
        Слишком много участников: при максимуме {maxSize} помещается {people(maxTotal)} (сейчас{' '}
        {count}).
      </Warn>
    )
  }
  return (
    <Ok>
      {teams} по {minSize}–{maxSize} человек — участники помещаются (мест: {minTotal}–{maxTotal}).
    </Ok>
  )
}

function Ok({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="status"
      className="mt-4 flex items-start gap-1.5 text-sm text-emerald-700 dark:text-emerald-400"
    >
      <Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}

function Warn({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="status"
      className="mt-4 flex items-start gap-1.5 text-sm text-amber-700 dark:text-amber-400"
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}
