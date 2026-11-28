// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { normalizeKeyCode, withKeyCode } from './keyboard'

describe('withKeyCode', () => {
  it.each([
    [' ', 'Space'],
    ['Spacebar', 'Space'],
    ['Enter', 'Enter'],
    ['Esc', 'Escape'],
    ['Escape', 'Escape'],
    ['ArrowLeft', 'ArrowLeft'],
    ['ArrowRight', 'ArrowRight'],
    ['ArrowUp', 'ArrowUp'],
    ['ArrowDown', 'ArrowDown'],
    ['Tab', 'Tab'],
  ])('восстанавливает code «%s» → %s', (key, code) => {
    const event = new KeyboardEvent('keydown', { key, code: '' })
    expect(withKeyCode(event).code).toBe(code)
  })

  it('не трогает настоящий code и неизвестные клавиши', () => {
    expect(withKeyCode(new KeyboardEvent('keydown', { key: 'a', code: 'KeyA' })).code).toBe('KeyA')
    expect(withKeyCode(new KeyboardEvent('keydown', { key: 'ф', code: '' })).code).toBe('')
    expect(withKeyCode(new KeyboardEvent('keydown', { key: 'Dead', code: '' })).code).toBe('')
  })

  it('React-обработчик правит вложенное нативное событие', () => {
    const native = new KeyboardEvent('keydown', { key: ' ', code: '' })
    const synthetic = { nativeEvent: native } as unknown as Parameters<typeof normalizeKeyCode>[0]

    normalizeKeyCode(synthetic)

    expect(native.code).toBe('Space')
  })
})
