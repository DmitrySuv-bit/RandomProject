import { describe, expect, it } from 'vitest'
import { GOD_POSITION_ID, POSITION_IDS } from '@/domain/positions'
import { CUSTOM_BADGE_CLASSES, positionBadgeClass, positionBadgeIcon } from './position-badge'

describe('positionBadgeClass', () => {
  it('цвета кастомных рангов не пересекаются с цветами дефолтных рангов и God', () => {
    const builtinAndGodClasses = new Set([
      ...POSITION_IDS.map((id) => positionBadgeClass(id)),
      positionBadgeClass(GOD_POSITION_ID),
    ])

    for (const customClass of CUSTOM_BADGE_CLASSES) {
      expect(builtinAndGodClasses.has(customClass)).toBe(false)
    }
  })

  it('разные кастомные ранги получают разные цвета из палитры', () => {
    const customPositions = [
      { id: 'c1' },
      { id: 'c2' },
      { id: 'c3' },
      { id: 'c4' },
    ]
    const colors = customPositions.map((p) => positionBadgeClass(p.id, customPositions))
    expect(new Set(colors).size).toBe(4)
  })
})

describe('positionBadgeIcon', () => {
  it('у каждого дефолтного ранга есть своя уникальная иконка, а у кастомных и God — нет', () => {
    const icons = POSITION_IDS.map((id) => positionBadgeIcon(id))
    expect(icons.every((icon) => icon !== null)).toBe(true)
    expect(new Set(icons).size).toBe(POSITION_IDS.length)

    expect(positionBadgeIcon('custom-1')).toBeNull()
    expect(positionBadgeIcon(GOD_POSITION_ID)).toBeNull()
  })
})
