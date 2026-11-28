import { isPosition, type BuiltinPosition, type CustomPosition, type Position } from './positions'
import type { ParticipantInput } from './types'

/** Ранг по умолчанию, если в CSV он не указан или не распознан */
export const FALLBACK_POSITION: BuiltinPosition = 'programmer'

export interface CsvParseOptions {
  removedBuiltinPositions?: readonly BuiltinPosition[]
  fallbackPosition?: Position
}

/** Нормализация для сравнения названий: без регистра, ё→е, без краёв */
function normalizeLabel(raw: string): string {
  return raw.toLowerCase().replace(/ё/g, 'е').trim()
}

/** Значения ячейки «Участвует», означающие «да» (пустая ячейка — тоже «да») */
const YES_VALUES: ReadonlySet<string> = new Set(['да', 'yes', 'true', '1', '+'])

/** Как экспорт пишет флаг участия в колонку «Участвует» */
export function csvIncludedValue(included: boolean): string {
  return included ? 'да' : 'нет'
}

/**
 * Читает байты CSV-файла в текст. Файл ждём в UTF-8; если это не UTF-8 —
 * читаем в Windows-1251: Excel в русской локали сохраняет «CSV» именно в ней,
 * а чтение «как UTF-8» превращает кириллицу в кракозябры.
 */
export function decodeCsvBytes(bytes: ArrayBuffer | Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1251').decode(bytes)
  }
}

/** Точное совпадение с названием пользовательского ранга (без учёта регистра) */
function matchCustomPosition(
  raw: string,
  customPositions: readonly CustomPosition[],
): Position | null {
  const normalized = normalizeLabel(raw)
  if (!normalized) return null
  const match = customPositions.find(
    (p) => p.label.toLowerCase().replace(/ё/g, 'е').trim() === normalized,
  )
  return match ? match.id : null
}

/**
 * Толерантное распознавание ранга:
 * «Программист», «Инженер программист», «Старший инженер программист»,
 * «Ведущий инженер программист», «Главный инженер программист»
 * (допускаются дефис, опечатка «програмист», буква ё).
 * Сначала точное совпадение с пользовательским рангом, затем встроенные.
 * Возвращает null, если определить не удалось.
 */
export function parsePositionValue(
  raw: string,
  customPositions: readonly CustomPosition[] = [],
  removedBuiltinPositions: readonly BuiltinPosition[] = [],
): Position | null {
  const custom = matchCustomPosition(raw, customPositions)
  if (custom) return custom

  const s = raw.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim()
  if (!s) return null

  let candidate: BuiltinPosition | null = null
  if (/^главн[а-я]*\s+инженер[\s-]+програм+ист$/.test(s)) candidate = 'chief-engineer'
  else if (/^ведущ[а-я]*\s+инженер[\s-]+програм+ист$/.test(s)) candidate = 'lead-engineer'
  else if (/^старш[а-я]*\s+инженер[\s-]+програм+ист$/.test(s)) candidate = 'senior-engineer'
  else if (/^инженер[\s-]+програм+ист$/.test(s)) candidate = 'engineer'
  else if (/^програм+ист$/.test(s)) candidate = 'programmer'

  if (!candidate || !isPosition(candidate) || removedBuiltinPositions.includes(candidate)) {
    return null
  }
  return candidate
}

/** Нераспознанный ранг из файла — кандидат в пользовательские */
export interface UnrecognizedRank {
  label: string
  /** Вес из колонки «Вес» (если она есть); null — колонки нет или значение не разобрать */
  weight: number | null
}

export interface CsvImportResult {
  rows: ParticipantInput[]
  /** Нераспознанные ранги (уникальные, в порядке появления); строкам поставлен Программист */
  unrecognizedRanks: UnrecognizedRank[]
  /** Непустые строки без ФИО */
  skippedLines: number
}

/** Автоопределение разделителя по количеству «;» и «,» в строке-образце */
function detectDelimiter(sample: string): string {
  const semicolons = (sample.match(/;/g) ?? []).length
  const commas = (sample.match(/,/g) ?? []).length
  return semicolons >= commas ? ';' : ','
}

/** Разбивает строку CSV с учётом кавычек (RFC 4180): `a;"b;c";"d""e"` → ['a', 'b;c', 'd"e'] */
function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const char = line[i]!
    if (inQuotes) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        current += char
      }
    } else if (char === '"') {
      inQuotes = true
    } else if (char === delimiter) {
      cells.push(current)
      current = ''
    } else {
      current += char
    }
  }
  cells.push(current)
  return cells.map((cell) => cell.trim())
}

/** Номера значимых колонок в строке данных */
interface ColumnIndexes {
  name: number
  position: number
  nickname: number | null
  weight: number | null
  /** Колонка «Участвует» (да/нет) — есть в резервной копии списка участников */
  included: number | null
}

/** Колонки по умолчанию (файл без заголовка): «ФИО;Ранг» */
const DEFAULT_COLUMNS: ColumnIndexes = {
  name: 0,
  position: 1,
  nickname: null,
  weight: null,
  included: null,
}

/**
 * Разбирает строку заголовка на номера колонок по названиям: «ФИО»,
 * «Ранг» (или старый «Должность»), «Прозвище», «Вес», «Участвует». Так понимается
 * и формат собственного экспорта «Команда;ФИО;Ранг;Прозвище;Вес» (вес — для
 * создания новых рангов), колонка «Команда» игнорируется, а резервная копия
 * списка участников приносит ещё и флаг участия.
 * null — строка не похожа на заголовок.
 */
function columnsFromHeader(cells: string[]): ColumnIndexes | null {
  const normalized = cells.map((cell) => cell.trim().toLowerCase())
  const name = normalized.findIndex((cell) => cell === 'фио')
  const position = normalized.findIndex(
    (cell) => cell.startsWith('ранг') || cell.startsWith('должност'),
  )
  if (name === -1 && position === -1) return null
  const nickname = normalized.findIndex((cell) => cell.startsWith('прозвищ'))
  const weight = normalized.findIndex((cell) => cell.startsWith('вес'))
  const included = normalized.findIndex((cell) => cell.startsWith('участв'))
  return {
    name: name === -1 ? DEFAULT_COLUMNS.name : name,
    position: position === -1 ? DEFAULT_COLUMNS.position : position,
    nickname: nickname === -1 ? null : nickname,
    weight: weight === -1 ? null : weight,
    included: included === -1 ? null : included,
  }
}

/**
 * Вес из ячейки колонки «Вес»: целое или дробное, запятая или точка
 * (Excel в русской локали пишет дробные через запятую).
 * null — ячейка пустая или значение не разобрать.
 */
function parseWeightValue(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const value = Number(trimmed.replace(',', '.'))
  if (!Number.isFinite(value) || value < 0) return null
  return value
}

/**
 * Разбор CSV со списком участников.
 * Без заголовка формат строки: «ФИО;Ранг» (или через запятую), ранг можно опустить.
 * С заголовком колонки определяются по названиям — так читается и собственный
 * экспорт «Команда;ФИО;Ранг;Прозвище;Вес»: прозвища восстанавливаются, а вес
 * из файла используется при создании пользовательских рангов. «Команда» игнорируется.
 * Кавычки разбираются по RFC 4180, BOM срезается.
 * Ранг ищется среди встроенных (толерантно) и пользовательских (по названию).
 * Нераспознанные ранги собираются в unrecognizedRanks — вызывающая сторона
 * может создать из них пользовательские ранги и разобрать файл заново.
 */
export function parseParticipantsCsv(
  text: string,
  customPositions: readonly CustomPosition[] = [],
  options: CsvParseOptions = {},
): CsvImportResult {
  const removedBuiltins = options.removedBuiltinPositions ?? []
  const fallbackPosition = options.fallbackPosition ?? FALLBACK_POSITION
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  const result: CsvImportResult = { rows: [], unrecognizedRanks: [], skippedLines: 0 }

  let index = 0
  while (index < lines.length && lines[index]!.trim() === '') index++
  if (index >= lines.length) return result

  const delimiter = detectDelimiter(lines[index]!)
  const columns = columnsFromHeader(splitCsvLine(lines[index]!, delimiter))
  if (columns) index++
  const cols = columns ?? DEFAULT_COLUMNS

  for (; index < lines.length; index++) {
    const line = lines[index]!
    if (line.trim() === '') continue
    const cells = splitCsvLine(line, delimiter)

    const fullName = cells[cols.name] ?? ''
    if (!fullName) {
      result.skippedLines++
      continue
    }

    const positionRaw = cells[cols.position] ?? ''
    const recognized = positionRaw
      ? parsePositionValue(positionRaw, customPositions, removedBuiltins)
      : null
    if (positionRaw && !recognized) {
      const isNew = !result.unrecognizedRanks.some(
        (rank) => normalizeLabel(rank.label) === normalizeLabel(positionRaw),
      )
      if (isNew) {
        const weightRaw = cols.weight !== null ? (cells[cols.weight] ?? '') : ''
        result.unrecognizedRanks.push({ label: positionRaw, weight: parseWeightValue(weightRaw) })
      }
    }
    const position = recognized ?? fallbackPosition

    const nickname = (cols.nickname !== null ? (cells[cols.nickname] ?? '') : '').trim()
    const row: ParticipantInput = { fullName, position }
    if (nickname) row.nickname = nickname
    // Флаг участия восстанавливается только из файла с колонкой «Участвует» (резервная копия)
    if (cols.included !== null) {
      const value = (cells[cols.included] ?? '').trim().toLowerCase()
      row.included = value === '' || YES_VALUES.has(value)
    }
    result.rows.push(row)
  }

  return result
}
