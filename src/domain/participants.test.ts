import { describe, expect, it } from 'vitest'
import { includedParticipants } from './participants'
import type { Participant } from './types'

function make(...flags: boolean[]): Participant[] {
  return flags.map((included, i) => ({
    id: `p${i + 1}`,
    fullName: `Участник ${i + 1}`,
    position: 'senior-engineer',
    nickname: '',
    included,
  }))
}

describe('includedParticipants', () => {
  it('оставляет только участников с галочкой, сохраняя порядок списка', () => {
    const participants = make(true, false, true, false)
    expect(includedParticipants(participants).map((p) => p.id)).toEqual(['p1', 'p3'])
  })

  it('пустой список и все снятые дают пустой набор', () => {
    expect(includedParticipants([])).toEqual([])
    expect(includedParticipants(make(false, false))).toEqual([])
  })
})
