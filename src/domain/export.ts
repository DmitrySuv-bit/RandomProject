import { csvIncludedValue } from './csv'
import { resolvePosition, weightOfPosition } from './positions'
import type { Participant, Settings, TeamsSnapshot } from './types'

/** Начало ячейки, которое табличный редактор примет за формулу, а не за текст */
const FORMULA_PREFIX = /^[=+\-@\t\r]/

/**
 * Экранирование ячейки CSV (RFC 4180: кавычки, разделители, переводы строк).
 * Текст, начинающийся с «=», «+», «-» или «@», предваряется апострофом — иначе
 * Excel и LibreOffice выполнят его как формулу.
 */
function escapeCell(value: string): string {
  const safe = FORMULA_PREFIX.test(value) ? `'${value}` : value
  if (/[";\r\n]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`
  }
  return safe
}

/** Название ранга участника: встроенное, «своё» или id, если ранг уже удалён */
function positionLabel(participant: Participant, settings: Settings): string {
  return resolvePosition(participant.position, settings)?.label ?? String(participant.position)
}

/**
 * CSV со составами команд: «Команда;ФИО;Ранг;Прозвище;Вес».
 * Разделитель «;» и CRLF — открывается в Excel без настроек.
 * Участник, снятый с галочки участия, остаётся в команде на экране (затемнён)
 * только до перераспределения — в файл он не попадает.
 */
export function teamsToCsv(
  result: TeamsSnapshot,
  participants: readonly Participant[],
  settings: Settings,
): string {
  const byId = new Map(participants.map((p) => [p.id, p] as const))
  const rows: string[] = ['Команда;ФИО;Ранг;Прозвище;Вес']

  for (const team of result.teams) {
    for (const memberId of team.memberIds) {
      const participant = byId.get(memberId)
      if (!participant?.included) continue
      rows.push(
        [
          team.name,
          participant.fullName,
          positionLabel(participant, settings),
          participant.nickname,
          String(weightOfPosition(participant.position, settings)),
        ]
          .map(escapeCell)
          .join(';'),
      )
    }
  }

  return rows.join('\r\n')
}

/**
 * Резервная копия списка участников: «ФИО;Ранг;Прозвище;Вес;Участвует».
 * Читается обычным импортом: ранги «свои» воссоздаются по названию и весу
 * из файла, флаг участия — из последней колонки.
 */
export function participantsToCsv(
  participants: readonly Participant[],
  settings: Settings,
): string {
  const rows: string[] = ['ФИО;Ранг;Прозвище;Вес;Участвует']

  for (const participant of participants) {
    rows.push(
      [
        participant.fullName,
        positionLabel(participant, settings),
        participant.nickname,
        String(weightOfPosition(participant.position, settings)),
        csvIncludedValue(participant.included),
      ]
        .map(escapeCell)
        .join(';'),
    )
  }

  return rows.join('\r\n')
}

function timestamp(now: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}-${pad(now.getMinutes())}`
}

/** Имя файла вида «команды-2026-11-18-23-30.csv» */
export function csvFileName(now = new Date()): string {
  return `команды-${timestamp(now)}.csv`
}

/** Имя резервной копии вида «участники-2026-11-18-23-30.csv» */
export function backupFileName(now = new Date()): string {
  return `участники-${timestamp(now)}.csv`
}

/** Скачивание CSV (BOM + UTF-8, чтобы Excel корректно показал кириллицу) */
export function downloadCsv(csv: string, fileName: string): void {
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
