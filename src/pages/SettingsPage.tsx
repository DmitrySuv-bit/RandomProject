import { ArrowRight, RotateCcw } from 'lucide-react'
import { backupFileName, downloadCsv, participantsToCsv } from '@/domain/export'
import { useAppStore } from '@/stores/app-store'
import { useUiStore } from '@/stores/ui-store'
import { Button } from '@/components/ui/Button'
import { ConfirmDangerButton } from '@/components/ui/ConfirmButton'
import { RuleBuilder } from '@/components/settings/RuleBuilder'
import { RulesList } from '@/components/settings/RulesList'
import { TeamSettingsCard } from '@/components/settings/TeamSettingsCard'
import { WeightsCard } from '@/components/settings/WeightsCard'

export function SettingsPage() {
  const participants = useAppStore((s) => s.participants)
  const settings = useAppStore((s) => s.settings)
  const resetAll = useAppStore((s) => s.resetAll)
  const setActiveTab = useUiStore((s) => s.setActiveTab)

  /**
   * Перед сбросом скачивает список участников: файл читается обычным
   * «Импортом CSV» — вернутся и ФИО, и ранги, и галочки участия.
   */
  const handleReset = () => {
    if (participants.length > 0) {
      try {
        downloadCsv(participantsToCsv(participants, settings), backupFileName())
      } catch {
        /* копию скачать не удалось — сброс всё равно подтверждён */
      }
    }
    resetAll()
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-bold">Настройки</h2>
        <Button variant="primary" className="ml-auto" onClick={() => setActiveTab('results')}>
          К распределению
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </div>

      <TeamSettingsCard />

      <WeightsCard />

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h3 className="text-base font-semibold">Правила размещения</h3>
        <div className="mt-4">
          <RuleBuilder />
        </div>
        <div className="mt-5">
          <RulesList />
        </div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50/60 px-5 py-4 dark:border-rose-500/30 dark:bg-rose-500/5">
        <div className="min-w-0 flex-1 basis-72">
          <h3 className="text-sm font-semibold text-rose-700 dark:text-rose-300">Сброс данных</h3>
          <p className="mt-0.5 text-sm text-rose-800 dark:text-rose-300/90">
            Участники, настройки, правила и результат будут удалены без возможности восстановления.
            Перед сбросом скачается резервная копия списка участников (CSV) — её можно вернуть через
            «Импорт CSV».
          </p>
        </div>
        <ConfirmDangerButton
          onConfirm={handleReset}
          icon={<RotateCcw className="size-4" aria-hidden="true" />}
          label="Сбросить всё"
          confirmLabel="Точно сбросить всё?"
        />
      </section>
    </div>
  )
}
