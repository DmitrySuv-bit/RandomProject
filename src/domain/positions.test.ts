import { describe, expect, it } from 'vitest'
import {
  GOD_POSITION,
  GOD_POSITION_ID,
  POSITION_IDS,
  activeBuiltinPositions,
  isLabelTaken,
  resolveParticipantPositions,
  resolvePosition,
  resolvePositions,
  weightOfPosition,
} from './positions'
import { DEFAULT_SETTINGS } from '@/stores/app-store'
import type { Settings } from './types'

function makeSettings(overrides: Partial<Settings> = {}): Settings {
  return { ...structuredClone(DEFAULT_SETTINGS), ...overrides }
}

describe('positions — удаление дефолтных рангов и скрытый ранг God', () => {
  it('по умолчанию все встроенные ранги активны, а God в настройках не отображается', () => {
    const settings = makeSettings()
    expect(activeBuiltinPositions(settings)).toHaveLength(POSITION_IDS.length)
    expect(resolvePositions(settings).some((p) => p.id === GOD_POSITION_ID)).toBe(false)
    expect(resolveParticipantPositions(settings).some((p) => p.id === GOD_POSITION_ID)).toBe(false)
  })

  it('удалённые встроенные ранги исчезают из activeBuiltinPositions и resolvePositions', () => {
    const settings = makeSettings({ removedBuiltinPositions: ['programmer', 'chief-engineer'] })
    expect(activeBuiltinPositions(settings).map((p) => p.id)).toEqual([
      'engineer',
      'senior-engineer',
      'lead-engineer',
    ])
    expect(resolvePosition('programmer', settings)).toBeUndefined()
    expect(weightOfPosition('programmer', settings)).toBe(0)
  })

  it('когда удалены все ранги, для участника доступен God с весом 100, но в resolvePositions его нет', () => {
    const settings = makeSettings({
      removedBuiltinPositions: [...POSITION_IDS],
      customPositions: [],
    })

    expect(resolvePositions(settings)).toEqual([])
    expect(resolveParticipantPositions(settings)).toEqual([GOD_POSITION])
    expect(GOD_POSITION).toMatchObject({ id: 'god', label: 'God', short: 'GOD', weight: 100 })
    expect(resolvePosition('god', settings)).toEqual(GOD_POSITION)
    expect(weightOfPosition('god', settings)).toBe(100)
  })

  it('если ранги восстановили, новый участник не видит God, а уже имеющий God сохраняет его в списке', () => {
    const settings = makeSettings()
    expect(resolveParticipantPositions(settings).some((p) => p.id === GOD_POSITION_ID)).toBe(false)

    const withCurrentGod = resolveParticipantPositions(settings, GOD_POSITION_ID)
    expect(withCurrentGod.some((p) => p.id === GOD_POSITION_ID)).toBe(true)
  })

  it('isLabelTaken не учитывает удалённые дефолтные ранги и скрытый God', () => {
    const settings = makeSettings({ removedBuiltinPositions: [...POSITION_IDS] })
    expect(isLabelTaken('Программист', settings)).toBe(false)
    expect(isLabelTaken('God', settings)).toBe(false)
  })
})
