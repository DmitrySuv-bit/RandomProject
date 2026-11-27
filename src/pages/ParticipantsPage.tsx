import { useState } from 'react'
import { ArrowRight, Dices, Sparkles, X } from 'lucide-react'
import { makeDemoParticipants } from '@/domain/demo'
import { includedParticipants } from '@/domain/participants'
import { useAppStore, type CsvImportSummary } from '@/stores/app-store'
import { useUiStore } from '@/stores/ui-store'
import { Button } from '@/components/ui/Button'
import { AddParticipantForm } from '@/components/participants/AddParticipantForm'
import { ImportCsvButton } from '@/components/participants/ImportCsvButton'
import { ParticipantsTable } from '@/components/participants/ParticipantsTable'

export function ParticipantsPage() {
  const participants = useAppStore((s) => s.participants)
  const addParticipants = useAppStore((s) => s.addParticipants)
  const importParticipantsCsv = useAppStore((s) => s.importParticipantsCsv)
  const regenerateAllNicknames = useAppStore((s) => s.regenerateAllNicknames)
  const setActiveTab = useUiStore((s) => s.setActiveTab)

  const [importSummary, setImportSummary] = useState<CsvImportSummary | null>(null)
  const [diceSpinKey, setDiceSpinKey] = useState(0)

  // Счётчик «участвуют / все» — показывается дробью, если кто-то снят с галочки
  const includedCount = includedParticipants(participants).length
  const excludedCount = participants.length - includedCount

  const handleCsvFile = async (file: File) => {
    const text = await file.text()
    setImportSummary(importParticipantsCsv(text))
  }

  const handleDemo = () => {
    const added = addParticipants(makeDemoParticipants())
    setImportSummary({ added, createdRanks: [], skipped: 0 })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex items-center gap-2 text-xl font-bold">
          Участники
          <span
            title={
              excludedCount > 0
                ? `Участвуют в распределении: ${includedCount} из ${participants.length}`
                : 'Все участники участвуют в распределении'
            }
            className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-sm font-semibold tabular-nums text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300"
          >
            {excludedCount > 0 ? `${includedCount} / ${participants.length}` : participants.length}
          </span>
        </h2>

        <div className="ml-auto flex flex-wrap gap-2">
          <ImportCsvButton onFile={handleCsvFile} />
          <Button onClick={handleDemo}>
            <Sparkles className="size-4" aria-hidden="true" />
            Заполнить примером
          </Button>
          <Button
            onClick={() => {
              setDiceSpinKey((k) => k + 1)
              regenerateAllNicknames()
            }}
            disabled={participants.length === 0}
          >
            <Dices
              key={diceSpinKey}
              aria-hidden="true"
              className={`size-4 ${diceSpinKey > 0 ? 'animate-icon-spin' : ''}`}
            />
            Обновить все прозвища
          </Button>
        </div>
      </div>

      {importSummary && <ImportBanner summary={importSummary} onClose={() => setImportSummary(null)} />}

      <AddParticipantForm />

      <ParticipantsTable />

      {participants.length > 0 && (
        <div className="flex justify-end">
          <Button variant="ghost" onClick={() => setActiveTab('settings')}>
            Перейти к настройкам
            <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      )}
    </div>
  )
}

function ImportBanner({ summary, onClose }: { summary: CsvImportSummary; onClose: () => void }) {
  const { added, createdRanks, skipped } = summary
  const nothing = added === 0

  return (
    <div
      role="status"
      className={`animate-pop-in rounded-2xl border p-4 text-sm ${
        nothing
          ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300'
          : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300'
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          {nothing ? (
            <p className="font-medium">В файле не найдено ни одного участника</p>
          ) : (
            <p className="font-medium">Добавлено участников: {added}</p>
          )}
          {createdRanks.length > 0 && (
            <p className="text-amber-600 dark:text-amber-400">
              Новые ранги добавлены в настройки: {createdRanks.join(', ')}
            </p>
          )}
          {skipped > 0 && <p className="opacity-70">Пропущено строк без ФИО: {skipped}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть"
          className="rounded-lg p-1 opacity-60 transition-opacity hover:opacity-100"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
