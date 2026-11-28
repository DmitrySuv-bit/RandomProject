import type { Team } from './types'

/** Вертикальная граница прямоугольника — та часть DOMRect, что нужна для расчёта */
export interface VerticalBounds {
  top: number
  bottom: number
}

/** Куда встанет перенесённый участник: команда и место в её текущем списке */
export interface DropPosition {
  teamId: string
  /** Вставка перед участником с этим индексом; длина списка — в конец */
  index: number
}

/** Середина прямоугольника по вертикали; null — прямоугольника нет */
export function verticalCenter(rect: VerticalBounds | null | undefined): number | null {
  if (!rect) return null
  return (rect.top + rect.bottom) / 2
}

/**
 * Встанет ли перенесённая карточка после цели: её центр ниже середины цели
 * (выше или на одном уровне — до неё).
 */
export function landsAfter(
  draggedCenterY: number | null,
  targetRect: VerticalBounds | null | undefined,
): boolean {
  const middle = verticalCenter(targetRect)
  return draggedCenterY !== null && middle !== null && draggedCenterY > middle
}

/**
 * Место вставки по цели переноса: команда — в конец её списка,
 * карточка участника — до или после неё (см. landsAfter).
 * null — цель не опознана (например, её уже нет в командах).
 */
export function dropPosition(
  overId: string,
  overRect: VerticalBounds | null | undefined,
  draggedCenterY: number | null,
  teams: readonly Team[],
): DropPosition | null {
  const team = teams.find((t) => t.id === overId)
  if (team) return { teamId: team.id, index: team.memberIds.length }

  const owner = teams.find((t) => t.memberIds.includes(overId))
  const overIndex = owner?.memberIds.indexOf(overId) ?? -1
  if (!owner || overIndex === -1) return null

  return { teamId: owner.id, index: overIndex + (landsAfter(draggedCenterY, overRect) ? 1 : 0) }
}
