// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { WeightsCard } from './WeightsCard'
import { useAppStore } from '@/stores/app-store'
import { setupUiTests } from '@/test/ui'

setupUiTests()

const state = () => useAppStore.getState()

describe('WeightsCard', () => {
  it('свободный «свой» ранг удаляется после подтверждения', () => {
    state().addCustomPosition('QA', 3)
    render(<WeightsCard />)

    const remove = screen.getByRole('button', { name: 'Удалить ранг QA' })
    expect(remove).toBeEnabled()
    fireEvent.click(remove)
    expect(state().settings.customPositions).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Подтвердить: Удалить ранг QA' }))

    expect(state().settings.customPositions).toHaveLength(0)
  })

  it('ранг, занятый участником, удалить нельзя — кнопка отключена и объясняет почему', () => {
    const qa = state().addCustomPosition('QA', 3)!
    state().addParticipant({ fullName: 'Иванов', position: qa })
    render(<WeightsCard />)

    const remove = screen.getByRole('button', { name: 'Удалить ранг QA' })
    expect(remove).toBeDisabled()
    expect(remove.getAttribute('title')).toMatch(/^Нельзя удалить: используется \(1\)/)
  })

  it('ранг, занятый только правилом «минимум» или наставничеством, тоже заблокирован', () => {
    // раньше карточка учитывала лишь «лимит»: кнопка была активна, а стор молча отказывал
    const qa = state().addCustomPosition('QA', 3)!
    const lead = state().addCustomPosition('Ведущий', 5)!
    state().addRule({ type: 'level-min', position: qa, minPerTeam: 1 })
    state().addRule({ type: 'mentor', juniorPosition: 'programmer', mentorPosition: lead })
    render(<WeightsCard />)

    for (const label of ['QA', 'Ведущий']) {
      const remove = screen.getByRole('button', { name: `Удалить ранг ${label}` })
      expect(remove).toBeDisabled()
      expect(remove.getAttribute('title')).toMatch(/используется \(1\)/)
    }
  })

  it('лимит по списку рангов блокирует и не первые ранги из списка', () => {
    state().addRule({
      type: 'level-cap',
      position: 'programmer',
      positions: ['programmer', 'senior-engineer'],
      maxPerTeam: 2,
    })
    render(<WeightsCard />)

    // второй ранг в списке не «главный» — раньше его занятость в карточке терялась
    expect(
      screen.getByRole('button', { name: 'Удалить ранг Старший инженер программист' }),
    ).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Удалить ранг Программист' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Удалить ранг Инженер программист' })).toBeEnabled()
  })

  it('вес ранга правится на месте', () => {
    render(<WeightsCard />)

    const weight = screen.getByRole('spinbutton', { name: 'Вес ранга Программист' })
    fireEvent.change(weight, { target: { value: '7' } })
    fireEvent.blur(weight)

    expect(state().settings.weights.programmer).toBe(7)
  })

  it('новый «свой» ранг добавляется с весом; дубликат названия не проходит', () => {
    render(<WeightsCard />)

    fireEvent.change(screen.getByRole('textbox', { name: 'Название нового ранга' }), {
      target: { value: 'Тимлид' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Добавить' }))

    expect(state().settings.customPositions[0]).toMatchObject({ label: 'Тимлид', weight: 3 })

    fireEvent.change(screen.getByRole('textbox', { name: 'Название нового ранга' }), {
      target: { value: 'тимлид' },
    })
    expect(screen.getByRole('button', { name: 'Добавить' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Добавить' })).toHaveAttribute(
      'title',
      'Такой ранг уже есть',
    )
  })
})
