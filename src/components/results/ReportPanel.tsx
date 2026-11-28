import { useEffect, useRef } from 'react'
import { Check, TriangleAlert, X } from 'lucide-react'
import type { Report, Team } from '@/domain/types'
import { EditableTeamName } from './EditableTeamName'
import { TeamBadge } from './TeamBadge'

interface ReportPanelProps {
  report: Report
  teams: readonly Team[]
  /** Переименование команды по клику на названии в таблице баланса */
  onRenameTeam?: (teamId: string, name: string) => void
}

/** Панель отчёта: баланс команд и статусы правил */
export function ReportPanel({ report, teams, onRenameTeam }: ReportPanelProps) {
  const violated = report.ruleResults.filter((r) => !r.ok)
  const fulfilledCount = report.ruleResults.length - violated.length
  const nameOf = (teamId: string) => teams.find((t) => t.id === teamId)?.name ?? '?'
  const indexOf = (teamId: string) => teams.findIndex((t) => t.id === teamId)
  // Ручной перенос может сломать размер команд — алгоритм за этим уже не следит
  const sizeIssues = report.balance.filter((b) => b.sizeIssue !== undefined)
  // «ровно 3» или «3–6» — без слова «человек», чтобы не подбирать склонение
  const boundsLabel =
    report.sizeBounds.min === report.sizeBounds.max
      ? `ровно ${report.sizeBounds.min}`
      : `${report.sizeBounds.min}–${report.sizeBounds.max}`

  // Подсвечиваем правила, чей статус (выполнено/нарушено) изменился после последнего действия
  const prevRuleOkRef = useRef<Map<string, boolean> | null>(null)
  const ruleRefs = useRef<Map<string, HTMLLIElement>>(new Map())

  useEffect(() => {
    const nextMap = new Map(report.ruleResults.map((r) => [r.ruleId, r.ok] as const))
    const prevMap = prevRuleOkRef.current
    prevRuleOkRef.current = nextMap
    if (!prevMap) return

    for (const [id, ok] of nextMap) {
      const prev = prevMap.get(id)
      if (prev !== undefined && prev !== ok) {
        const el = ruleRefs.current.get(id)
        if (!el) continue
        el.classList.remove('animate-rule-pulse')
        void el.offsetWidth
        el.classList.add('animate-rule-pulse')
      }
    }
  }, [report.ruleResults])

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <h3 className="text-base font-semibold">Баланс</h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Разброс сумм весов:{' '}
            <span
              className={`font-semibold tabular-nums transition-colors duration-200 ${
                report.spread === 0 ? 'text-emerald-600 dark:text-emerald-400' : ''
              }`}
            >
              {report.spread}
            </span>
          </p>
          {sizeIssues.length > 0 && (
            <p
              role="status"
              className="mt-2 flex items-start gap-1.5 rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                В команде должно быть {boundsLabel} — размер вышел за границы:{' '}
                {sizeIssues
                  .map((balance) => `${nameOf(balance.teamId)} (${balance.count})`)
                  .join(', ')}
              </span>
            </p>
          )}
          {/* table-fixed: ширины колонок не зависят от содержимого — редактирование не двигает таблицу */}
          <table className="mt-3 w-full table-fixed text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] uppercase tracking-wider text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                <th scope="col" className="w-[45%] px-2 py-1.5 font-semibold">
                  Команда
                </th>
                <th scope="col" className="px-2 py-1.5 font-semibold">
                  Люди
                </th>
                <th scope="col" className="px-2 py-1.5 font-semibold">
                  Σ вес
                </th>
                <th scope="col" className="px-2 py-1.5 font-semibold">
                  ⌀ вес
                </th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {report.balance.map((balance) => (
                <tr
                  key={balance.teamId}
                  className="border-t border-slate-100 dark:border-slate-800"
                >
                  <td className="py-1.5 pl-2 pr-2 font-medium">
                    <span className="flex items-center gap-1.5">
                      {indexOf(balance.teamId) >= 0 && (
                        <TeamBadge
                          index={indexOf(balance.teamId)}
                          className="h-4.5 w-4.5 text-[10px]"
                        />
                      )}
                      <EditableTeamName
                        value={nameOf(balance.teamId)}
                        onRename={
                          onRenameTeam ? (name) => onRenameTeam(balance.teamId, name) : undefined
                        }
                        /* в таблице имя одной строкой — обрезаем многоточием */
                        buttonClassName="truncate"
                        inputClassName="-my-[3px]"
                      />
                    </span>
                  </td>
                  <td className="px-2 py-1.5">
                    <span className="inline-flex min-w-7 items-center justify-center rounded-full bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {balance.count}
                    </span>
                  </td>
                  <td className="px-2 py-1.5">
                    <span className="inline-flex min-w-7 items-center justify-center rounded-full bg-indigo-50 px-1.5 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                      {balance.totalWeight}
                    </span>
                  </td>
                  <td className="px-2 py-1.5">
                    {balance.count > 0 ? (
                      <span className="inline-flex min-w-7 items-center justify-center rounded-full bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        {Math.round(balance.avgWeight * 10) / 10}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div>
          <h3 className="flex flex-wrap items-baseline gap-2 text-base font-semibold">
            Правила
            <span className="text-sm font-normal text-slate-500 dark:text-slate-400">
              {violated.length === 0
                ? `все выполнены (${fulfilledCount})`
                : `нарушено ${violated.length} из ${report.ruleResults.length}`}
            </span>
          </h3>

          {report.ruleResults.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Правил нет — распределение зависит только от весов и рандома.
            </p>
          ) : (
            <ul className="mt-2 max-h-60 space-y-1.5 overflow-y-auto pr-1">
              {report.ruleResults.map((ruleResult) => (
                <li
                  key={ruleResult.ruleId}
                  ref={(node) => {
                    if (node) ruleRefs.current.set(ruleResult.ruleId, node)
                    else ruleRefs.current.delete(ruleResult.ruleId)
                  }}
                  onAnimationEnd={(event) => {
                    if (event.animationName === 'rule-pulse') {
                      event.currentTarget.classList.remove('animate-rule-pulse')
                    }
                  }}
                  className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-sm transition-colors duration-200 ${
                    ruleResult.ok
                      ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-500/30 dark:bg-emerald-500/10'
                      : ruleResult.soft
                        ? 'border-amber-200 bg-amber-50/60 dark:border-amber-500/30 dark:bg-amber-500/10'
                        : 'border-rose-200 bg-rose-50/60 dark:border-rose-500/30 dark:bg-rose-500/10'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 shrink-0 ${
                      ruleResult.ok
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : ruleResult.soft
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {ruleResult.ok ? <Check className="size-4" /> : <X className="size-4" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block">
                      {ruleResult.label}
                      {ruleResult.soft && (
                        <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 align-middle text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                          желательно
                        </span>
                      )}
                    </span>
                    {!ruleResult.ok && (
                      <span
                        className={`block text-xs ${
                          ruleResult.soft
                            ? 'text-amber-600/80 dark:text-amber-300/80'
                            : 'text-rose-600/80 dark:text-rose-300/80'
                        }`}
                      >
                        {ruleResult.message}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  )
}
