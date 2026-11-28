import { useMemo } from 'react'
import { X } from 'lucide-react'
import { describeRule } from '@/domain/rules'
import { resolvePosition } from '@/domain/positions'
import type { Rule } from '@/domain/types'
import { useAppStore } from '@/stores/app-store'
import { ConfirmIconButton } from '@/components/ui/ConfirmButton'

const TYPE_META: Record<Rule['type'], { label: string; className: string }> = {
  together: {
    label: 'вместе',
    className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  },
  'group-together': {
    label: 'вместе',
    className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  },
  separate: {
    label: 'раздельно',
    className: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  },
  'group-separate': {
    label: 'раздельно',
    className: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  },
  'level-cap': {
    label: 'лимит',
    className: 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300',
  },
  'level-min': {
    label: 'минимум',
    className: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300',
  },
  pin: {
    label: 'закреплён',
    className: 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300',
  },
  mentor: {
    label: 'наставник',
    className: 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-500/20 dark:text-fuchsia-300',
  },
}

/** Список правил с чекбоксами, приоритетом и удалением */
export function RulesList() {
  const rules = useAppStore((s) => s.settings.rules)
  const participants = useAppStore((s) => s.participants)
  const settings = useAppStore((s) => s.settings)
  const toggleRule = useAppStore((s) => s.toggleRule)
  const setRulePriority = useAppStore((s) => s.setRulePriority)
  const removeRule = useAppStore((s) => s.removeRule)

  const byId = useMemo(() => new Map(participants.map((p) => [p.id, p])), [participants])

  if (rules.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
        Правил пока нет — добавьте первое через конструктор выше.
      </p>
    )
  }

  return (
    <ul className="space-y-2">
      {rules.map((rule) => {
        const meta = TYPE_META[rule.type]
        const soft = rule.priority === 'soft'
        // одно и то же описание — в тексте правила и в имени его галочки
        const label = describeRule(
          rule,
          (id) => byId.get(id),
          (position) => resolvePosition(position, settings)?.label ?? String(position),
          (teamIndex) => settings.teamNames[teamIndex]?.trim() || `Команда ${teamIndex + 1}`,
        )
        return (
          <li
            key={rule.id}
            className="animate-pop-in flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 px-3 py-2 transition-colors duration-200 dark:border-slate-800"
          >
            <input
              type="checkbox"
              checked={rule.enabled}
              onChange={() => toggleRule(rule.id)}
              aria-label={`${label} — ${rule.enabled ? 'отключить' : 'включить'}`}
              className="size-4 cursor-pointer accent-indigo-600"
            />
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${meta.className}`}>
              {meta.label}
            </span>
            <span
              className={`min-w-0 flex-1 text-sm transition-colors duration-150 ${
                rule.enabled ? '' : 'text-slate-500 line-through dark:text-slate-400'
              }`}
            >
              {label}
            </span>
            <button
              type="button"
              onClick={() => setRulePriority(rule.id, soft ? 'strict' : 'soft')}
              title={
                soft
                  ? 'Желательное правило: нарушается, если мешает строгим. Нажмите, чтобы сделать строгим'
                  : 'Строгое правило. Нажмите, чтобы сделать желательным'
              }
              aria-pressed={soft}
              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors duration-150 ${
                soft
                  ? 'bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700'
                  : 'bg-indigo-50 text-indigo-600 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25'
              }`}
            >
              {soft ? 'желательно' : 'строго'}
            </button>
            <ConfirmIconButton
              title="Удалить правило"
              ariaLabel="Удалить правило"
              onConfirm={() => removeRule(rule.id)}
              icon={<X className="size-4" aria-hidden="true" />}
            />
          </li>
        )
      })}
    </ul>
  )
}
