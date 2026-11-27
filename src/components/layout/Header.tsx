import { useMemo } from 'react'
import { Dices, SlidersHorizontal, Trophy, Users, type LucideIcon } from 'lucide-react'
import { distributionSignature } from '@/domain/distribution-signature'
import { includedParticipants } from '@/domain/participants'
import { useAppStore } from '@/stores/app-store'
import { useUiStore, type TabId } from '@/stores/ui-store'
import { ThemeToggle } from './ThemeToggle'

const TABS: ReadonlyArray<{ id: TabId; label: string; Icon: LucideIcon }> = [
  { id: 'participants', label: 'Участники', Icon: Users },
  { id: 'settings', label: 'Настройки', Icon: SlidersHorizontal },
  { id: 'results', label: 'Результат', Icon: Trophy },
]

export function Header() {
  const activeTab = useUiStore((s) => s.activeTab)
  const setActiveTab = useUiStore((s) => s.setActiveTab)
  const participants = useAppStore((s) => s.participants)
  const settings = useAppStore((s) => s.settings)
  const result = useAppStore((s) => s.result)

  const includedCount = useMemo(() => includedParticipants(participants).length, [participants])
  const staleResult = useMemo(() => {
    if (!result) return false
    return result.sourceSignature !== distributionSignature(participants, settings)
  }, [result, participants, settings])

  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/80 backdrop-blur dark:border-slate-800 dark:bg-slate-900/80">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <h1 className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
          <span
            aria-hidden="true"
            className="flex size-8 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm"
          >
            <Dices className="size-4.5" />
          </span>
          Рандомайзер команд
        </h1>

        <nav
          className="ml-auto flex items-center gap-1 rounded-xl bg-slate-200/60 p-1 dark:bg-slate-800/60"
          aria-label="Разделы"
        >
          {TABS.map(({ id, label, Icon }) => {
            const active = activeTab === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-all duration-150 ${
                  active
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
                {id === 'participants' && participants.length > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[11px] font-semibold tabular-nums leading-4 ${
                      active
                        ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/25 dark:text-indigo-200'
                        : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {includedCount}
                  </span>
                )}
                {id === 'results' && result && (
                  <span
                    aria-hidden="true"
                    title={staleResult ? 'Состав устарел' : 'Команды собраны'}
                    className={`size-2 rounded-full ${
                      staleResult ? 'bg-amber-400' : 'bg-emerald-500'
                    }`}
                  />
                )}
              </button>
            )
          })}
        </nav>

        <ThemeToggle />
      </div>
    </header>
  )
}
