import type { Settings } from './types'

/** Встроенные ранги (порядок — по возрастанию веса) */
export const POSITION_IDS = [
  'programmer',
  'engineer',
  'senior-engineer',
  'lead-engineer',
  'chief-engineer',
] as const

export type BuiltinPosition = (typeof POSITION_IDS)[number]

/**
 * Ранг: один из встроенных или id пользовательского ранга.
 * Открытый строковый тип — `(string & {})` сохраняет автодополнение литералов.
 */
export type Position = BuiltinPosition | (string & {})

/** Пользовательский ранг, созданный в настройках */
export interface CustomPosition {
  id: string
  /** Отображаемое название */
  label: string
  /** Короткая метка для бейджей */
  short: string
  weight: number
}

export interface PositionInfo {
  id: BuiltinPosition
  /** Отображаемое название */
  label: string
  /** Короткая метка для бейджей */
  short: string
  defaultWeight: number
}

export const POSITIONS: readonly PositionInfo[] = [
  { id: 'programmer', label: 'Программист', short: 'ПР', defaultWeight: 1 },
  { id: 'engineer', label: 'Инженер программист', short: 'ИП', defaultWeight: 2 },
  { id: 'senior-engineer', label: 'Старший инженер программист', short: 'СИП', defaultWeight: 3 },
  { id: 'lead-engineer', label: 'Ведущий инженер программист', short: 'ВИП', defaultWeight: 4 },
  { id: 'chief-engineer', label: 'Главный инженер программист', short: 'ГИП', defaultWeight: 5 },
]

export const POSITION_BY_ID: Readonly<Record<BuiltinPosition, PositionInfo>> = Object.fromEntries(
  POSITIONS.map((p) => [p.id, p]),
) as Record<BuiltinPosition, PositionInfo>

export const DEFAULT_WEIGHTS: Record<BuiltinPosition, number> = Object.fromEntries(
  POSITIONS.map((p) => [p.id, p.defaultWeight]),
) as Record<BuiltinPosition, number>

export function isPosition(value: unknown): value is BuiltinPosition {
  return typeof value === 'string' && (POSITION_IDS as readonly string[]).includes(value)
}

/** Ранг с актуальным весом: встроенный или пользовательский */
export interface ResolvedPosition {
  id: Position
  label: string
  short: string
  weight: number
  builtin: boolean
}

export const GOD_POSITION_ID = 'god' as const

/** Скрытый ранг по умолчанию, доступный при выборе участника, если все остальные ранги удалены */
export const GOD_POSITION: ResolvedPosition = {
  id: GOD_POSITION_ID,
  label: 'God',
  short: 'GOD',
  weight: 100,
  builtin: false,
}

export function isGodPosition(value: unknown): value is typeof GOD_POSITION_ID {
  return value === GOD_POSITION_ID
}

/** Активные (неудалённые) встроенные ранги */
export function activeBuiltinPositions(settings: Settings): readonly PositionInfo[] {
  const removed = new Set(settings.removedBuiltinPositions ?? [])
  return POSITIONS.filter((p) => !removed.has(p.id))
}

/** Все настроенные ранги: активные встроенные (вес из настроек) + пользовательские (без скрытого God) */
export function resolvePositions(settings: Settings): ResolvedPosition[] {
  const builtins: ResolvedPosition[] = activeBuiltinPositions(settings).map((p) => ({
    id: p.id,
    label: p.label,
    short: p.short,
    weight: settings.weights[p.id],
    builtin: true,
  }))
  const customs: ResolvedPosition[] = settings.customPositions.map((p) => ({
    id: p.id,
    label: p.label,
    short: p.short,
    weight: p.weight,
    builtin: false,
  }))
  return [...builtins, ...customs]
}

/**
 * Ранги для выбора участнику: настроенные ранги, а если все удалены — скрытый ранг God (вес 100).
 * Если у существующего участника уже выбран God, он сохраняется в списке даже при добавлении других рангов.
 */
export function resolveParticipantPositions(
  settings: Settings,
  currentPosition?: Position,
): ResolvedPosition[] {
  const configured = resolvePositions(settings)
  if (configured.length === 0) return [GOD_POSITION]
  if (currentPosition === GOD_POSITION_ID) return [...configured, GOD_POSITION]
  return configured
}

/** Информация о ранге по id; undefined для неизвестного id (например, удалённого) */
export function resolvePosition(id: Position, settings: Settings): ResolvedPosition | undefined {
  if (id === GOD_POSITION_ID) return GOD_POSITION
  return resolvePositions(settings).find((p) => p.id === id)
}

/** Актуальный вес ранга (0 для неизвестного или удалённого id) */
export function weightOfPosition(id: Position, settings: Settings): number {
  if (id === GOD_POSITION_ID) return GOD_POSITION.weight
  if (isPosition(id)) {
    const removed = settings.removedBuiltinPositions ?? []
    return removed.includes(id) ? 0 : settings.weights[id]
  }
  return settings.customPositions.find((p) => p.id === id)?.weight ?? 0
}

/** Короткая метка из названия: первые буквы слов, до 3 символов */
export function shortFromLabel(label: string): string {
  const letters = label.replaceAll(/\s+/g, '').slice(0, 3).toUpperCase()
  return letters || '?'
}

/** Занято ли такое название ранга (без учёта регистра) */
export function isLabelTaken(label: string, settings: Settings): boolean {
  const normalized = label.trim().toLowerCase()
  if (!normalized) return true
  return resolvePositions(settings).some((p) => p.label.toLowerCase() === normalized)
}
