import { useDraggable, useDndContext, useDroppable } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical } from 'lucide-react'
import { landsAfter, verticalCenter } from '@/domain/drop-position'
import { resolvePosition } from '@/domain/positions'
import type { Participant } from '@/domain/types'
import { useAppStore } from '@/stores/app-store'
import { positionBadgeClass } from '@/components/ui/position-badge'

interface ParticipantChipProps {
  participant: Participant
  /** Команда, в которой лежит карточка — цель ищется внутри команды под указателем */
  teamId: string
  weight: number
  /** Подсветка от поиска на вкладке «Результат» */
  highlighted?: boolean
  /** Участник снят с галочки участия — остаётся в команде только до перераспределения */
  excluded?: boolean
  /** Карточка только что вставлена сюда перетаскиванием */
  justInserted?: boolean
}

/**
 * Перетаскиваемая карточка участника внутри команды. Она же — цель переноса:
 * отпущенный на ней участник встанет до или после неё.
 */
export function ParticipantChip({
  participant,
  teamId,
  weight,
  highlighted = false,
  excluded = false,
  justInserted = false,
}: ParticipantChipProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: participant.id,
  })
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: participant.id,
    data: { type: 'participant', teamId },
  })
  const { over, active } = useDndContext()

  // Линия на карточке-цели: сверху — перенесённый встанет до неё, снизу — после
  const landing =
    isOver && over && active
      ? landsAfter(verticalCenter(active.rect.current.translated), over.rect)
        ? 'after'
        : 'before'
      : null

  const settings = useAppStore((s) => s.settings)
  const info = resolvePosition(participant.position, settings)

  return (
    <li
      ref={(node) => {
        setNodeRef(node)
        setDropRef(node)
      }}
      data-participant-id={participant.id}
      {...listeners}
      {...attributes}
      style={{ transform: CSS.Translate.toString(transform) }}
      title={
        excluded
          ? 'Исключён из распределения — перераспределите, чтобы обновить состав'
          : 'Перетащите на нужное место'
      }
      className={`group relative flex cursor-grab touch-none select-none items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm shadow-sm transition-[box-shadow,border-color,background-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 active:cursor-grabbing dark:border-slate-700 dark:bg-slate-800 ${
        highlighted
          ? 'border-amber-400 bg-amber-50 ring-2 ring-amber-400 dark:border-amber-500/60 dark:bg-amber-500/10 dark:ring-amber-500/60'
          : ''
      } ${isOver ? 'border-indigo-400 dark:border-indigo-500/60' : ''} ${
        isDragging ? 'z-10 opacity-50 ring-2 ring-indigo-400' : ''
      } ${justInserted && !isDragging ? 'z-10 animate-chip-insert' : ''}`}
    >
      <GripVertical
        aria-hidden="true"
        className="size-3.5 shrink-0 text-slate-300 transition-colors group-hover:text-slate-400 dark:text-slate-600 dark:group-hover:text-slate-400"
      />
      <span className={`flex min-w-0 flex-1 items-center gap-2.5 ${excluded ? 'opacity-50' : ''}`}>
        <span
          title={info?.label ?? String(participant.position)}
          className={`w-8 shrink-0 rounded-full py-0.5 text-center text-[11px] font-bold ${positionBadgeClass(
            participant.position,
          )}`}
        >
          {info?.short ?? '?'}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium" title={participant.fullName}>
            {participant.fullName}
          </span>
          <span
            className="block truncate text-xs italic text-slate-400 dark:text-slate-500"
            title={participant.nickname}
          >
            {participant.nickname || '—'}
          </span>
        </span>
        <span className="shrink-0 text-xs tabular-nums text-slate-400 dark:text-slate-500">{weight}</span>
      </span>
      {excluded && (
        <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-700 dark:text-slate-400">
          не участвует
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
