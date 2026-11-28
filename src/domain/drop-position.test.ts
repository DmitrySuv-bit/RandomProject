import { describe, expect, it } from 'vitest'
import { dropPosition, landsAfter, verticalCenter } from './drop-position'
import type { Team } from './types'

const teams: Team[] = [
  { id: 't1', name: 'Команда 1', memberIds: ['a', 'b', 'c'] },
  { id: 't2', name: 'Команда 2', memberIds: ['d', 'e'] },
]

describe('dropPosition', () => {
  it('цель — команда: в конец её списка, положение карточки не важно', () => {
    expect(dropPosition('t1', null, null, teams)).toEqual({ teamId: 't1', index: 3 })
    expect(dropPosition('t2', { top: 0, bottom: 400 }, 999, teams)).toEqual({
      teamId: 't2',
      index: 2,
    })
  })

  it('цель — карточка, перенесёмая выше её середины: встанет до неё', () => {
    // карточка «b» занимает 100–150, середина — 125
    expect(dropPosition('b', { top: 100, bottom: 150 }, 124, teams)).toEqual({
      teamId: 't1',
      index: 1,
    })
  })

  it('цель — карточка, перенесёмая ниже её середины: встанет после неё', () => {
    expect(dropPosition('b', { top: 100, bottom: 150 }, 126, teams)).toEqual({
      teamId: 't1',
      index: 2,
    })
    expect(dropPosition('d', { top: 300, bottom: 350 }, 400, teams)).toEqual({
      teamId: 't2',
      index: 1,
    })
  })

  it('ровно на середине — до цели', () => {
    expect(dropPosition('b', { top: 100, bottom: 150 }, 125, teams)).toEqual({
      teamId: 't1',
      index: 1,
    })
  })

  it('без положения переносимой карточки — до цели', () => {
    expect(dropPosition('e', { top: 0, bottom: 50 }, null, teams)).toEqual({
      teamId: 't2',
      index: 1,
    })
  })

  it('неизвестная цель — null', () => {
    expect(dropPosition('ghost', null, 10, teams)).toBeNull()
  })
})

describe('verticalCenter и landsAfter', () => {
  it('середина прямоугольника; без прямоугольника — null', () => {
    expect(verticalCenter({ top: 10, bottom: 20 })).toBe(15)
    expect(verticalCenter(null)).toBeNull()
    expect(verticalCenter(undefined)).toBeNull()
  })

  it('после цели — только когда центр переносимой строго ниже её середины', () => {
    expect(landsAfter(51, { top: 0, bottom: 100 })).toBe(true)
    expect(landsAfter(50, { top: 0, bottom: 100 })).toBe(false)
    expect(landsAfter(null, { top: 0, bottom: 100 })).toBe(false)
    expect(landsAfter(60, null)).toBe(false)
  })
})
