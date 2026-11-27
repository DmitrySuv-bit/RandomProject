import { Code2, Cpu, Crown, Rocket, Star, type LucideIcon } from 'lucide-react'
import type { BuiltinPosition, CustomPosition, Position } from '@/domain/positions'

const DEFAULT_BADGE_CLASSES = {
  programmer: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  engineer: 'bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300',
  'senior-engineer': 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  'lead-engineer': 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  'chief-engineer': 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
  god: 'bg-purple-100 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300',
} as const

/** Иконки для дефолтных рангов, чтобы визуально отделять их от кастомных и скрытого God */
const DEFAULT_BADGE_ICONS: Readonly<Record<BuiltinPosition, LucideIcon>> = {
  programmer: Code2,
  engineer: Cpu,
  'senior-engineer': Rocket,
  'lead-engineer': Star,
  'chief-engineer': Crown,
}

/** Палитра для пользовательских рангов — не пересекается с цветами дефолтных рангов и God */
export const CUSTOM_BADGE_CLASSES = [
  'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300',
  'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300',
  'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-500/15 dark:text-fuchsia-300',
  'bg-lime-100 text-lime-700 dark:bg-lime-500/15 dark:text-lime-300',
  'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
  'bg-pink-100 text-pink-700 dark:bg-pink-500/15 dark:text-pink-300',
  'bg-cyan-100 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300',
  'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
] as const

function hashPositionId(id: string): number {
  let hash = 0
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0
  }
  return hash
}

/** Цветовая градация бейджей рангов: дефолтные, God (purple), свои (отдельная палитра) */
export function positionBadgeClass(
  position: Position,
  customPositions: readonly Pick<CustomPosition, 'id'>[] = [],
): string {
  if (position in DEFAULT_BADGE_CLASSES) {
    return DEFAULT_BADGE_CLASSES[position as keyof typeof DEFAULT_BADGE_CLASSES]
  }
  const index = customPositions.findIndex((p) => p.id === position)
  const paletteIndex = index >= 0 ? index : hashPositionId(position)
  return CUSTOM_BADGE_CLASSES[paletteIndex % CUSTOM_BADGE_CLASSES.length]!
}

/** Иконка дефолтного ранга; null для кастомных рангов и скрытого God */
export function positionBadgeIcon(position: Position): LucideIcon | null {
  if (position in DEFAULT_BADGE_ICONS) {
    return DEFAULT_BADGE_ICONS[position as BuiltinPosition]
  }
  return null
}
