import { useState } from 'react'
import { ArrowRight, Dices, Sparkles, X } from 'lucide-react'
import { decodeCsvBytes } from '@/domain/csv'
import { makeDemoParticipants } from '@/domain/demo'
import { includedParticipants } from '@/domain/participants'
import type { Participant } from '@/domain/types'
import { useAppStore, type CsvImportSummary } from '@/stores/app-store'
import { useUiStore } from '@/stores/ui-store'
import { Button } from '@/components/ui/Button'
import { UndoBanner } from '@/components/ui/UndoBanner'
import { AddParticipantForm } from '@/components/participants/AddParticipantForm'
import { ImportCsvButton } from '@/components/participants/ImportCsvButton'
import { ParticipantsTable } from '@/components/participants/ParticipantsTable'

/** Итог импорта для баннера: либо сводка, либо сообщение об ошибке чтения */
type ImportFeedback = { summary: CsvImportSummary } | { error: string }

export function ParticipantsPage() {
  const participants = useAppStore((s) => s.participants)
  const addParticipants = useAppStore((s) => s.addParticipants)
  const importParticipantsCsv = useAppStore((s) => s.importParticipantsCsv)
  const regenerateAllNicknames = useAppStore((s) => s.regenerateAllNicknames)
  const restoreNicknames = useAppStore((s) => s.restoreNicknames)
  const setActiveTab = useUiStore((s) => s.setActiveTab)

  const [importFeedback, setImportFeedback] = useState<ImportFeedback | null>(null)
  /** Прозвища до «Обновить все» — для отмены: среди них могут быть введённые вручную */
  const [nicknameUndo, setNicknameUndo] = useState<ReadonlyArray<
    Pick<Participant, 'id' | 'nickname'>
  > | null>(null)
  const [diceSpinKey, setDiceSpinKey] = useState(0)

  // Счётчик «участвуют / все» — показывается дробью, если кто-то снят с галочки
  const includedCount = includedParticipants(participants).length
  const excludedCount = participants.length - includedCount

  const handleCsvFile = async (file: File) => {
    try {
      // Байты, а не file.text(): Excel в русской локали сохраняет CSV в Windows-1251
      const text = decodeCsvBytes(await file.arrayBuffer())
      setImportFeedback({ summary: importParticipantsCsv(text) })
    } catch {
      setImportFeedback({
        error: 'Не удалось прочитать файл. Сохраните таблицу в формате CSV и попробуйте ещё раз.',
      })
    }
  }

  const handleDemo = () => {
    const added = addParticipants(makeDemoParticipants())
    setImportFeedback({ summary: { added, createdRanks: [], skipped: 0 } })
  }

  const handleRegenerateAll = () => {
    setDiceSpinKey((k) => k + 1)
    setNicknameUndo(participants.map((p) => ({ id: p.id, nickname: p.nickname })))
    regenerateAllNicknames()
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
          {/* Пример — помощь для первого запуска: в непустой список его не доложат */}
          {participants.length === 0 && (
            <Button onClick={handleDemo}>
              <Sparkles className="size-4" aria-hidden="true" />
              Заполнить примером
            </Button>
          )}
          <Button onClick={handleRegenerateAll} disabled={participants.length === 0}>
            <Dices
              key={diceSpinKey}
              aria-hidden="true"
              className={`size-4 ${diceSpinKey > 0 ? 'animate-icon-spin' : ''}`}
            />
            Обновить все прозвища
          </Button>
        </div>
      </div>

      {importFeedback && (
        <ImportBanner feedback={importFeedback} onClose={() => setImportFeedback(null)} />
      )}

      {nicknameUndo && (
        <UndoBanner
          message="Прозвища обновлены"
          onUndo={() => restoreNicknames(nicknameUndo)}
          onClose={() => setNicknameUndo(null)}
        />
      )}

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

function ImportBanner({ feedback, onClose }: { feedback: ImportFeedback; onClose: () => void }) {
  const error = 'error' in feedback ? feedback.error : null
  const { added, createdRanks, skipped } =
    'summary' in feedback ? feedback.summary : { added: 0, createdRanks: [], skipped: 0 }
  const failed = error !== null || added === 0

  return (
    <div
      role={error !== null ? 'alert' : 'status'}
      className={`animate-pop-in rounded-2xl border p-4 text-sm ${
        failed
          ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300'
          : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300'
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          {error !== null ? (
            <p className="font-medium">{error}</p>
          ) : (
            <>
              <p className="font-medium">Добавлено участников: {added}</p>
              {createdRanks.length > 0 && (
                <p className="text-amber-700 dark:text-amber-400">
                  Новые ранги добавлены в настройки: {createdRanks.join(', ')}
                </p>
              )}
              {skipped > 0 && <p className="opacity-70">Пропущено строк без ФИО: {skipped}</p>}
            </>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть"
          className="rounded-lg p-1 opacity-60 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
