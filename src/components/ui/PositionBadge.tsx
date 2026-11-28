import { createElement } from 'react'
import type { CustomPosition, Position } from '@/domain/positions'
import { positionBadgeClass, positionBadgeIcon } from './position-badge'

interface PositionBadgeProps {
  position: Position
  short: string
  title?: string
  customPositions?: readonly Pick<CustomPosition, 'id'>[]
  size?: 'sm' | 'md'
  /** Дополнительные классы — например, фиксированная ширина, чтобы колонка бейджей была ровной */
  className?: string
}

const SIZE_CLASSES: Record<NonNullable<PositionBadgeProps['size']>, string> = {
  sm: 'min-w-8 px-1.5 py-0.5 text-[11px]',
  md: 'min-w-9 px-2 py-0.5 text-xs',
}

/** Бейдж ранга: дефолтные выделяются иконкой, кастомные — отдельной палитрой без иконки */
export function PositionBadge({
  position,
  short,
  title,
  customPositions = [],
  size = 'sm',
  className = '',
}: PositionBadgeProps) {
  const Icon = positionBadgeIcon(position)
  const colorClass = positionBadgeClass(position, customPositions)

  return (
    <span
      title={title}
      className={`inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full text-center font-bold ${SIZE_CLASSES[size]} ${colorClass} ${className}`}
    >
      {Icon && createElement(Icon, { className: 'size-3 shrink-0', 'aria-hidden': true })}
      <span>{short}</span>
    </span>
  )
}
