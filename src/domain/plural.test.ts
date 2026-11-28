import { describe, expect, it } from 'vitest'
import { HUMAN_FORMS_AFTER_PO, PERSON_FORMS, pluralRu, TEAM_FORMS } from './plural'

describe('pluralRu', () => {
  it.each([
    [1, 'команда'],
    [2, 'команды'],
    [4, 'команды'],
    [5, 'команд'],
    [11, 'команд'],
    [14, 'команд'],
    [21, 'команда'],
    [22, 'команды'],
    [25, 'команд'],
    [100, 'команд'],
    [101, 'команда'],
    [111, 'команд'],
  ])('%i → %s', (count, expected) => {
    expect(pluralRu(count, TEAM_FORMS)).toBe(expected)
  })

  it('«по N» после числа: одному — человеку, двум — человека, пяти — человек', () => {
    expect(`5 команд по 1 ${pluralRu(1, HUMAN_FORMS_AFTER_PO)}`).toBe('5 команд по 1 человеку')
    expect(`2 команды по 3 ${pluralRu(3, HUMAN_FORMS_AFTER_PO)}`).toBe('2 команды по 3 человека')
    expect(`2 команды по 6 ${pluralRu(6, HUMAN_FORMS_AFTER_PO)}`).toBe('2 команды по 6 человек')
    expect(`1 ${pluralRu(1, PERSON_FORMS)}`).toBe('1 человек')
    expect(`3 ${pluralRu(3, PERSON_FORMS)}`).toBe('3 человека')
  })
})
