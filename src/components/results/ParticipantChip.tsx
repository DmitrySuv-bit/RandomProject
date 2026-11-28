import { useId, type KeyboardEvent } from 'react'
import { useDraggable, useDndContext, useDroppable } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { ArrowRightLeft, ChevronDown, GripVertical, Scale } from 'lucide-react'
import { landsAfter, verticalCenter } from '@/domain/drop-position'
import { normalizeKeyCode } from '@/domain/keyboard'
import { resolvePosition } from '@/domain/positions'
import type { Participant, Team } from '@/domain/types'
import { useAppStore } from '@/stores/app-store'
import { PositionBadge } from '@/components/ui/PositionBadge'

interface ParticipantChipProps {
  participant: Participant
  /** Команда, в которой лежит карточка — цель ищется внутри команды под указателем */
  teamId: string
  weight: number
  /** Все команды результата — для списка «в команду» */
  teams: readonly Team[]
  /** Подсветка от поиска на вкладке «Результат» */
  highlighted?: boolean
  /** Участник снят с галочки участия — остаётся в команде только до перераспределения */
  excluded?: boolean
  /** Карточка только что вставлена сюда перетаскиванием */
  justInserted?: boolean
}

/**
 * Карточка участника внутри команды. Перетаскивается за ручку (слева): она же
 * запускает перенос с клавиатуры. Список справа переносит в другую команду
 * без перетаскивания — для клавиатуры и телефона.
 */
export function ParticipantChip({
  participant,
  teamId,
  weight,
  teams,
  highlighted = false,
  excluded = false,
  justInserted = false,
}: ParticipantChipProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, isDragging } =
    useDraggable({ id: participant.id })
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: participant.id,
    data: { type: 'participant', teamId },
  })
  const { over, active } = useDndContext()
  const settings = useAppStore((s) => s.settings)
  const moveParticipant = useAppStore((s) => s.moveParticipant)
  const selectId = useId()

  // Линия на карточке-цели: сверху — перенесённый встанет до неё, снизу — после
  const landing =
    isOver && over && active
      ? landsAfter(verticalCenter(active.rect.current.translated), over.rect)
        ? 'after'
        : 'before'
      : null

  const info = resolvePosition(participant.position, settings)

  // dnd-kit различает клавиши переноса по code; экранные и виртуальные клавиатуры
  // нередко присылают его пустым — восстанавливаем code по key до обработчика dnd-kit
  const activatorListeners: Record<string, Function> = { ...listeners }
  if (listeners?.onKeyDown) {
    activatorListeners.onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
      normalizeKeyCode(event)
      listeners.onKeyDown(event)
    }
  }

  return (
    <li
      ref={(node) => {
        setNodeRef(node)
        setDropRef(node)
      }}
      data-participant-id={participant.id}
      style={{ transform: CSS.Translate.toString(transform) }}
      title={
        excluded
          ? 'Исключён из распределения — перераспределите, чтобы обновить состав'
          : 'Перетащите за ручку или выберите команду в списке справа'
      }
      className={`group relative flex select-none items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm shadow-sm transition-[box-shadow,border-color,background-color] duration-150 active:cursor-grabbing dark:border-slate-700 dark:bg-slate-800 ${
        highlighted
          ? 'border-amber-400 bg-amber-50 ring-2 ring-amber-400 dark:border-amber-500/60 dark:bg-amber-500/10 dark:ring-amber-500/60'
          : ''
      } ${isOver ? 'border-indigo-400 dark:border-indigo-500/60' : ''} ${
        isDragging ? 'z-10 opacity-50 ring-2 ring-indigo-400' : ''
      } ${justInserted && !isDragging ? 'z-10 animate-chip-insert' : ''}`}
    >
      {/* Ручка: touch-none только на ней — остальную карточку телефон проматывает как страницу */}
      <button
        ref={setActivatorNodeRef}
        {...activatorListeners}
        {...attributes}
        aria-label={`Перенести ${participant.fullName}: стрелками выберите место, Enter — поставить`}
        className="-ml-0.5 shrink-0 cursor-grab touch-none rounded-md p-1 text-slate-300 transition-colors hover:bg-slate-100 hover:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 active:cursor-grabbing dark:text-slate-600 dark:hover:bg-slate-700 dark:hover:text-slate-300"
      >
        <GripVertical aria-hidden="true" className="size-3.5" />
      </button>
      <span className={`flex min-w-0 flex-1 items-center gap-2.5 ${excluded ? 'opacity-50' : ''}`}>
        <PositionBadge
          position={participant.position}
          short={info?.short ?? '?'}
          title={info?.label ?? String(participant.position)}
          customPositions={settings.customPositions}
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium" title={participant.fullName}>
            {participant.fullName}
          </span>
          <span
            className="block truncate text-xs italic text-slate-500 dark:text-slate-400"
            title={participant.nickname}
          >
            {participant.nickname || '—'}
          </span>
        </span>
        <span
          title={`Вес ранга: ${weight}`}
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-indigo-50 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
        >
          <Scale aria-hidden="true" className="size-3" />
          <span className="sr-only">Вес ранга: </span>
          {weight}
        </span>
      </span>
      {excluded && (
        <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-700 dark:text-slate-400">
          не участвует
        </span>
      )}
      {teams.length > 1 && (
        <span className="relative flex shrink-0 items-center">
          <label htmlFor={selectId} className="sr-only">
            Перенести «{participant.fullName}» в команду
          </label>
          <ArrowRightLeft
            aria-hidden="true"
            className="pointer-events-none absolute left-1.5 size-3.5 text-slate-400 dark:text-slate-500"
          />
          <select
            id={selectId}
            value={teamId}
            title="Перенести в другую команду"
            onChange={(event) => moveParticipant(participant.id, event.target.value)}
            className="cursor-pointer appearance-none rounded-lg border border-slate-200 bg-white py-1 pl-6 pr-5 text-xs font-medium tabular-nums text-slate-500 transition-colors duration-150 hover:border-slate-300 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:border-slate-600 dark:hover:bg-slate-700"
          >
            {teams.map((team, index) => (
              <option key={team.id} value={team.id}>
                {index + 1}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden="true"
            className="pointer-events-none absolute right-1 size-3 text-slate-400 dark:text-slate-500"
          />
        </span>
      )}
      {/* z-20: линия заметна и поверх полупрозрачной переносимой карточки */}
      {landing && (
        <span
          aria-hidden="true"
          className={`animate-drop-line absolute left-2 right-2 z-20 h-0.5 rounded-full bg-indigo-500 ${
            landing === 'before' ? '-top-1' : '-bottom-1'
          }`}
        />
      )}
    </li>
  )
}
