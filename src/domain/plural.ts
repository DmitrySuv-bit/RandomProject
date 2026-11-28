/** Формы слова для согласования с числом: «команда», «команды», «команд» */
export type PluralForms = readonly [one: string, few: string, many: string]

/**
 * Русское склонение по числу: pluralRu(3, ['команда', 'команды', 'команд']) → «команды».
 * Формы подбираются под подстановку после числа: «21 команда», «22 команды», «25 команд».
 */
export function pluralRu(count: number, forms: PluralForms): string {
  const abs = Math.abs(count) % 100
  const last = abs % 10
  if (abs > 10 && abs < 20) return forms[2]
  if (last > 1 && last < 5) return forms[1]
  if (last === 1) return forms[0]
  return forms[2]
}

/** «человек» после числа с предлогом «по»: «по 1 человеку», «по 2 человека», «по 5 человек» */
export const HUMAN_FORMS_AFTER_PO: PluralForms = ['человеку', 'человека', 'человек']

export const TEAM_FORMS: PluralForms = ['команда', 'команды', 'команд']
export const PERSON_FORMS: PluralForms = ['человек', 'человека', 'человек']
