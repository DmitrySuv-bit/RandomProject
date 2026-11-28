import type { KeyboardEventHandler } from 'react'

/**
 * Стрелки в группе role="radiogroup": переносят фокус на соседнюю «радиокнопку»
 * и сразу выбирают её (так требует WAI-ARIA). Без этого каждая кнопка — отдельный
 * таб-стоп, а стрелки ничего не делают.
 * `onSelect` получает индекс кнопки в порядке следования; у выбранной кнопки
 * tabIndex должен быть 0, у остальных −1.
 */
export function useRovingRadio(
  onSelect: (index: number) => void,
): KeyboardEventHandler<HTMLElement> {
  return (event) => {
    const step =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0
    if (step === 0) return
    event.preventDefault()

    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')]
    if (buttons.length === 0) return
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const next = current === -1 ? 0 : (current + step + buttons.length) % buttons.length
    buttons[next]?.focus()
    onSelect(next)
  }
}
