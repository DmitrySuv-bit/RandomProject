import type { KeyboardEvent as ReactKeyboardEvent } from 'react'

/** code клавиши по её key — для событий, пришедших без code */
const CODE_BY_KEY: Readonly<Record<string, string>> = {
  ' ': 'Space',
  Spacebar: 'Space',
  Enter: 'Enter',
  Esc: 'Escape',
  Escape: 'Escape',
  ArrowUp: 'ArrowUp',
  ArrowDown: 'ArrowDown',
  ArrowLeft: 'ArrowLeft',
  ArrowRight: 'ArrowRight',
  Tab: 'Tab',
}

/**
 * Восстанавливает `code` клавиши, если событие пришло без него.
 *
 * dnd-kit различает клавиши переноса именно по `code` («Space», «ArrowRight»…),
 * а экранные и виртуальные клавиатуры нередко присылают пустой `code` —
 * без этой поправки перенос с такой клавиатуры не заводился бы.
 */
export function withKeyCode(event: KeyboardEvent): KeyboardEvent {
  if (!event.code && event.key in CODE_BY_KEY) {
    Object.defineProperty(event, 'code', { value: CODE_BY_KEY[event.key], configurable: true })
  }
  return event
}

/** React-обработчик keydown с восстановлением code у вложенного события */
export function normalizeKeyCode(event: ReactKeyboardEvent<HTMLElement>): void {
  withKeyCode(event.nativeEvent)
}
