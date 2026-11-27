import type { Position } from '@/domain/positions'

/** Цветовая градация бейджей рангов: Junior (sky), Middle (emerald), Senior (amber), свои (indigo) */
export function positionBadgeClass(position: Position): string {
  switch (position) {
    case 'junior-minus':
    case 'junior-plus':
      return 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
    case 'middle-minus':
    case 'middle-plus':
      return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
    case 'senior-minus':
    case 'senior-plus':
      return 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
    default:
      return 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
  }
}
