// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { SettingsPage } from './SettingsPage'
import { useAppStore } from '@/stores/app-store'
import { useUiStore } from '@/stores/ui-store'
import { addPeople, setupUiTests } from '@/test/ui'

setupUiTests()

const state = () => useAppStore.getState()

/** Перехватывает скачивание: возвращает имя файла и содержимое «скачанного» CSV */
function captureDownloads(): { fileName: () => string; content: () => Promise<string> } {
  const blobs: Blob[] = []
  const RealBlob = Blob
  // класс-перехватчик вместо глобального Blob: приложение создаёт его при скачивании
  vi.stubGlobal(
    'Blob',
    class extends RealBlob {
      constructor(parts: BlobPart[], options?: BlobPropertyBag) {
        super(parts, options)
        blobs.push(this)
      }
    },
  )
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:backup')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  let fileName = ''
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    fileName = this.download
  })
  return { fileName: () => fileName, content: () => blobs[0]!.text() }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('SettingsPage', () => {
  it('перед сбросом скачивает резервную копию участников; сам сброс — после подтверждения', async () => {
    const [, petr] = addPeople(['Иванов', 'Петров'])
    state().setParticipantIncluded(petr!.id, false)
    state().setTeamCount(4)
    const downloads = captureDownloads()
    render(<SettingsPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Сбросить всё' }))
    // первый клик только просит подтверждение — данные на месте
    expect(state().participants).toHaveLength(2)
    expect(state().settings.teamCount).toBe(4)

    fireEvent.click(screen.getByRole('button', { name: 'Точно сбросить всё?' }))

    expect(state().participants).toHaveLength(0)
    expect(state().settings.teamCount).toBe(2)
    expect(downloads.fileName()).toMatch(/^участники-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}\.csv$/)

    // копия читается обычным импортом: возвращаются ФИО, ранги и галочки участия
    const backup = await downloads.content()
    expect(backup).toContain('ФИО;Ранг;Прозвище;Вес;Участвует')
    const summary = state().importParticipantsCsv(backup)
    expect(summary.added).toBe(2)
    expect(state().participants.map((p) => [p.fullName, p.included])).toEqual([
      ['Иванов', true],
      ['Петров', false],
    ])
  })

  it('кнопка «К распределению» открывает вкладку результата', () => {
    render(<SettingsPage />)

    fireEvent.click(screen.getByRole('button', { name: 'К распределению' }))

    expect(useUiStore.getState().activeTab).toBe('results')
  })

  it('конструктор правил: стрелки переключают тип и приоритет правила', () => {
    addPeople(['Иванов', 'Петров'])
    render(<SettingsPage />)

    const together = screen.getByRole('radio', { name: 'Вместе' })
    const separate = screen.getByRole('radio', { name: 'Раздельно' })
    together.focus()
    fireEvent.keyDown(together, { key: 'ArrowRight' })

    expect(document.activeElement).toBe(separate)
    // режим «раздельно» выбран — подпись подсказывает это в конструкторе
    expect(screen.getByText('— каждый в отдельной команде')).toBeInTheDocument()

    const strict = screen.getByRole('radio', { name: 'Строго' })
    const soft = screen.getByRole('radio', { name: 'Желательно' })
    strict.focus()
    fireEvent.keyDown(strict, { key: 'ArrowRight' })

    expect(document.activeElement).toBe(soft)
    expect(soft).toBeChecked()
  })
})
