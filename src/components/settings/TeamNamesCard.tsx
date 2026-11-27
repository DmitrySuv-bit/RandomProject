import { useEffect, useRef, useState } from 'react'
import { Dices } from 'lucide-react'
import { useAppStore } from '@/stores/app-store'
import { Button } from '@/components/ui/Button'

/** Карточка «Названия команд»: своё имя для каждой команды или сгенерированное */
export function TeamNamesCard() {
  const { teamCount, teamNames } = useAppStore((s) => s.settings)
  const setTeamName = useAppStore((s) => s.setTeamName)
  const generateTeamNames = useAppStore((s) => s.generateTeamNames)
  const [spinKey, setSpinKey] = useState(0)
  const [highlightNames, setHighlightNames] = useState(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [])

  const handleGenerate = () => {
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
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold">Названия команд</h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Пустые поля получают случайное название при распределении; кнопка перегенерирует все
            названия сразу.
          </p>
        </div>
        <Button onClick={handleGenerate} disabled={teamCount === 0}>
          <Dices
            key={spinKey}
            aria-hidden="true"
            className={`size-4 ${spinKey > 0 ? 'animate-icon-spin' : ''}`}
          />
          Сгенерировать
        </Button>
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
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
    </section>
  )
}
