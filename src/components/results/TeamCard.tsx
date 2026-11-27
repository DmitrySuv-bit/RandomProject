import { useDndContext, useDroppable } from '@dnd-kit/core'
import type { Position } from '@/domain/positions'
import type { Participant, Team, TeamBalance } from '@/domain/types'
import { EditableTeamName } from './EditableTeamName'
import { ParticipantChip } from './ParticipantChip'
import { TeamBadge } from './TeamBadge'

interface TeamCardProps {
  team: Team
  /** Порядковый номер команды — для бейджа */
  index: number
  balance: TeamBalance | undefined
  participantsById: ReadonlyMap<string, Participant>
  /** Вес ранга (встроенного или пользовательского) */
  weightOf: (position: Position) => number
  /** Подсвеченные поиском участники */
  highlightedIds?: ReadonlySet<string>
  /** ID участника, только что вставленного перетаскиванием */
  insertedId?: string | null
  /** Переименование команды (не передан — название статичное) */
  onRename?: (name: string) => void
}

/** Карточка команды: номер, название, баланс и перетаскиваемые участники */
export function TeamCard({
  team,
  index,
  balance,
  participantsById,
  weightOf,
  highlightedIds,
  insertedId,
  onRename,
}: TeamCardProps) {
  const { setNodeRef, isOver } = useDroppable({ id: team.id, data: { type: 'team' } })
  const { over } = useDndContext()
  // Команда подсвечена, когда цель — сама карточка (пустая команда) или любой её участник
  const targeted = isOver || (over !== null && team.memberIds.includes(String(over.id)))

  const count = balance?.count ?? team.memberIds.length
  const totalWeight = balance?.totalWeight ?? 0
  const avgWeight = balance && balance.count > 0 ? Math.round(balance.avgWeight * 10) / 10 : null

  return (
    <section
      ref={setNodeRef}
      style={{ animationDelay: `${Math.min(index * 50, 250)}ms` }}
      className={`animate-team-enter flex flex-col rounded-2xl border bg-white p-4 shadow-sm transition-colors duration-200 dark:bg-slate-900 ${
        targeted
          ? 'border-indigo-400 ring-2 ring-indigo-400/60 dark:border-indigo-500'
          : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      <header className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <TeamBadge index={index} className="h-7 w-7 text-sm shadow-sm" />
          <h3 className="min-w-0 flex-1 text-lg font-bold leading-7 text-slate-900 dark:text-white">
            {/* инпут выше текста на рамку+паддинги — компенсируем, чтобы карточка не прыгала */}
            <EditableTeamName
              value={team.name}
              onRename={onRename}
              inputClassName="-my-[3px]"
              buttonClassName="break-words"
            />
          </h3>
        </div>
        <div
          title={`${count} участников, суммарный вес ${totalWeight}`}
          className="flex shrink-0 items-center gap-1 text-xs tabular-nums"
        >
          <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            {count} чел
          </span>
          <span className="rounded-full bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
            Σ {totalWeight}
          </span>
          {avgWeight !== null && (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              ⌀ {avgWeight}
            </span>
          )}
        </div>
      </header>

      {team.memberIds.length === 0 ? (
        <p
          className={`rounded-xl border border-dashed p-3 text-center text-sm transition-colors duration-200 ${
            targeted
              ? 'border-indigo-300 text-indigo-500 dark:border-indigo-500/60 dark:text-indigo-400'
              : 'border-slate-300 text-slate-400 dark:border-slate-700 dark:text-slate-500'
          }`}
        >
          Перетащите участника сюда
        </p>
      ) : (
        <ul className="space-y-1.5">
          {team.memberIds.map((id) => {
            const participant = participantsById.get(id)
            if (!participant) return null
            return (
              <ParticipantChip
                key={id}
                participant={participant}
                teamId={team.id}
                weight={weightOf(participant.position)}
                highlighted={highlightedIds?.has(id)}
                excluded={!participant.included}
                justInserted={insertedId === id}
              />
            )
          })}
        </ul>
      )}
    </section>
  )
}
