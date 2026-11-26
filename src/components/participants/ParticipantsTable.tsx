import { useEffect, useRef } from 'react'
import { includedParticipants } from '@/domain/participants'
import { resolvePosition, weightOfPosition } from '@/domain/positions'
import { useAppStore } from '@/stores/app-store'
import { EditableText } from '@/components/ui/EditableText'
import { IconButton } from '@/components/ui/IconButton'
import { PositionSelect } from './PositionSelect'

const CHECKBOX_CLASS = 'size-4 cursor-pointer accent-indigo-600'

/** Таблица участников: галочка участия, ФИО и прозвище (правятся кликом), ранг и действия */
export function ParticipantsTable() {
  const participants = useAppStore((s) => s.participants)
  const settings = useAppStore((s) => s.settings)
  const updateParticipant = useAppStore((s) => s.updateParticipant)
  const removeParticipant = useAppStore((s) => s.removeParticipant)
  const regenerateNickname = useAppStore((s) => s.regenerateNickname)
  const setParticipantIncluded = useAppStore((s) => s.setParticipantIncluded)
  const setAllParticipantsIncluded = useAppStore((s) => s.setAllParticipantsIncluded)
  const renameParticipant = useAppStore((s) => s.renameParticipant)
  const setParticipantNickname = useAppStore((s) => s.setParticipantNickname)

  if (participants.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-slate-700 dark:bg-slate-900">
        <div className="text-5xl" aria-hidden="true">
          🐾
        </div>
        <p className="mt-4 text-lg font-medium">Список пуст</p>
        <p className="mt-1 text-slate-500 dark:text-slate-400">
          Добавьте первого участника через форму выше, импортируйте CSV-файл или заполните примером.
        </p>
      </div>
    )
  }

  const includedCount = includedParticipants(participants).length
  const allIncluded = includedCount === participants.length
  const allExcluded = includedCount === 0

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      {/* Всегда на виду: поясняет смысл галочек и показывает, сколько человек попадёт в команды */}
      <p
        role="status"
        className="border-b border-slate-200 px-4 py-2.5 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400"
      >
        В распределении участвуют{' '}
        <span className="font-semibold tabular-nums text-slate-700 dark:text-slate-200">
          {includedCount}
        </span>{' '}
        из{' '}
        <span className="font-semibold tabular-nums text-slate-700 dark:text-slate-200">
          {participants.length}
        </span>{' '}
        — исключённые остаются в списке, но в команды не попадают.
      </p>

      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs font-medium uppercase tracking-wide text-slate-400 dark:border-slate-800">
            <th scope="col" className="w-12 px-4 py-3 font-medium">
              <SelectAllCheckbox
                allIncluded={allIncluded}
                someExcluded={!allIncluded && !allExcluded}
                onChange={() => setAllParticipantsIncluded(!allIncluded)}
              />
            </th>
            <th scope="col" className="w-12 px-4 py-3 font-medium">
              №
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              ФИО
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Ранг
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Прозвище
            </th>
            <th scope="col" className="w-20 px-4 py-3 font-medium">
              <span className="sr-only">Действия</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {participants.map((participant, index) => {
            const info = resolvePosition(participant.position, settings)
            // Исключённый затемнён, но остаётся редактируемым; у ФИО и прозвища затемнение
            // переносим с ячейки на кнопку, чтобы открытое поле ввода не выглядело отключённым
            const contentClass = participant.included ? '' : 'opacity-50'
            return (
              <tr
                key={participant.id}
                className="border-b border-slate-100 last:border-0 hover:bg-slate-50/80 dark:border-slate-800/60 dark:hover:bg-slate-800/40"
              >
                <td className="px-4 py-2.5">
                  <input
                    type="checkbox"
                    checked={participant.included}
                    onChange={() => setParticipantIncluded(participant.id, !participant.included)}
                    aria-label={`Участвует в распределении: ${participant.fullName}`}
                    title="Участвует в распределении"
                    className={CHECKBOX_CLASS}
                  />
                </td>
                <td className={`px-4 py-2.5 text-slate-400 ${contentClass}`}>{index + 1}</td>
                <td className="px-4 py-2.5">
                  <EditableText
                    value={participant.fullName}
                    onCommit={(fullName) => renameParticipant(participant.id, fullName)}
                    title="Изменить ФИО"
                    inputLabel={`ФИО: ${participant.fullName}`}
                    maxLength={100}
                    selectAllOnFocus
                    buttonClassName={`font-medium ${contentClass}`}
                    inputClassName="-my-[3px] font-medium"
                  />
                </td>
                <td className={`px-4 py-2.5 ${contentClass}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <PositionSelect
                      value={participant.position}
                      onChange={(position) => updateParticipant(participant.id, { position })}
                    />
                    <span
                      title={`${info?.label ?? participant.position}: вес ${weightOfPosition(participant.position, settings)}`}
                      className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                    >
                      {info?.short ?? '?'} · {weightOfPosition(participant.position, settings)}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-2.5">
                  <EditableText
                    value={participant.nickname}
                    onCommit={(nickname) => setParticipantNickname(participant.id, nickname)}
                    title="Изменить прозвище"
                    inputLabel={`Прозвище: ${participant.fullName}`}
                    fallback="—"
                    maxLength={60}
                    selectAllOnFocus
                    buttonClassName={`italic text-slate-500 dark:text-slate-400 ${contentClass}`}
                    inputClassName="-my-[3px] italic"
                  />
                </td>
                <td className="px-4 py-2.5">
                  <div className="flex items-center justify-end gap-1">
                    <IconButton
                      title="Другое прозвище"
                      aria-label={`Другое прозвище для ${participant.fullName}`}
                      onClick={() => regenerateNickname(participant.id)}
                    >
                      🎲
                    </IconButton>
                    <IconButton
                      title="Удалить участника"
                      aria-label={`Удалить ${participant.fullName}`}
                      onClick={() => removeParticipant(participant.id)}
                    >
                      🗑️
                    </IconButton>
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

interface SelectAllCheckboxProps {
  allIncluded: boolean
  /** Исключена только часть участников — галочка показывает неопределённое состояние */
  someExcluded: boolean
  onChange: () => void
}

/** Галочка в шапке таблицы: включает или исключает сразу всех (тройное состояние) */
function SelectAllCheckbox({ allIncluded, someExcluded, onChange }: SelectAllCheckboxProps) {
  const ref = useRef<HTMLInputElement>(null)

  // indeterminate — не HTML-атрибут, ставится только через DOM
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = someExcluded
  }, [someExcluded])

  return (
    <input
      ref={ref}
      type="checkbox"
      checked={allIncluded}
      onChange={onChange}
      aria-label="Отметить всех участников"
      title={allIncluded ? 'Исключить всех из распределения' : 'Включить всех в распределение'}
      className={CHECKBOX_CLASS}
    />
  )
}
