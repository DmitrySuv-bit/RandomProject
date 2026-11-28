import { useState, type FormEvent } from 'react'
import { UserPlus } from 'lucide-react'
import { POSITIONS, resolveParticipantPositions, type Position } from '@/domain/positions'
import { useAppStore } from '@/stores/app-store'
import { Button } from '@/components/ui/Button'
import { PositionSelect } from './PositionSelect'

/** Форма добавления участника: ФИО + ранг */
export function AddParticipantForm() {
  const addParticipant = useAppStore((s) => s.addParticipant)
  const settings = useAppStore((s) => s.settings)
  const [fullName, setFullName] = useState('')
  const [position, setPosition] = useState<Position>(POSITIONS[2]!.id) // Старший инженер программист по умолчанию

  const availablePositions = resolveParticipantPositions(settings)
  const fallbackPosition =
    availablePositions.find((p) => p.id === POSITIONS[2]!.id)?.id ?? availablePositions[0]!.id
  const selectedPosition = availablePositions.some((p) => p.id === position)
    ? position
    : fallbackPosition

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const name = fullName.trim()
    if (!name) return
    addParticipant({ fullName: name, position: selectedPosition })
    setFullName('')
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <input
        value={fullName}
        maxLength={100}
        onChange={(event) => setFullName(event.target.value)}
        placeholder="ФИО, например Иванов Иван"
        aria-label="ФИО участника"
        className="min-w-0 flex-1 basis-64 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400"
      />
      <PositionSelect
        value={selectedPosition}
        onChange={setPosition}
        ariaLabel="Ранг нового участника"
      />
      <Button variant="primary" type="submit" disabled={!fullName.trim()}>
        <UserPlus className="size-4" aria-hidden="true" />
        Добавить
      </Button>
    </form>
  )
}
