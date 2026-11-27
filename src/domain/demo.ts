import type { Position } from './positions'
import type { ParticipantInput } from './types'

/** Демо-список для быстрого опробования интерфейса */
const DEMO_PEOPLE: ReadonlyArray<readonly [string, Position]> = [
  ['Иванов Иван Иванович', 'programmer'],
  ['Петров Пётр Петрович', 'engineer'],
  ['Сидоров Сидор Сидорович', 'engineer'],
  ['Кузнецова Анна Сергеевна', 'engineer'],
  ['Смирнов Алексей Дмитриевич', 'senior-engineer'],
  ['Васильева Мария Андреевна', 'senior-engineer'],
  ['Попов Николай Иванович', 'senior-engineer'],
  ['Соколова Екатерина Павловна', 'senior-engineer'],
  ['Лебедев Дмитрий Романович', 'lead-engineer'],
  ['Козлова Ольга Викторовна', 'lead-engineer'],
  ['Новиков Артём Олегович', 'lead-engineer'],
  ['Морозова Дарья Игоревна', 'lead-engineer'],
  ['Волков Сергей Александрович', 'lead-engineer'],
  ['Зайцева Полина Максимовна', 'lead-engineer'],
  ['Павлов Игорь Валерьевич', 'chief-engineer'],
  ['Семёнова Алина Руслановна', 'chief-engineer'],
  ['Голубев Максим Кириллович', 'chief-engineer'],
  ['Виноградова Ксения Львовна', 'chief-engineer'],
  ['Богданов Станислав Янович', 'chief-engineer'],
  ['Воробьёва Валерия Артёмовна', 'programmer'],
  ['Фёдоров Роман Григорьевич', 'senior-engineer'],
  ['Михайлова Юлия Николаевна', 'lead-engineer'],
  ['Беляев Антон Егорович', 'engineer'],
  ['Тарасова Вера Степановна', 'chief-engineer'],
]

export function makeDemoParticipants(): ParticipantInput[] {
  return DEMO_PEOPLE.map(([fullName, position]) => ({ fullName, position }))
}
