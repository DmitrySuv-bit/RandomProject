import { EditableText } from '@/components/ui/EditableText'

interface EditableTeamNameProps {
  value: string
  /** Переименование (не передан — название статичное) */
  onRename?: (name: string) => void
  /** Дополнительные классы кнопки (типографика контекста) */
  buttonClassName?: string
  /** Дополнительные классы поля ввода */
  inputClassName?: string
}

/** Название команды с inline-редактированием: клик → ввод → Enter/blur сохраняет, Esc отменяет */
export function EditableTeamName({
  value,
  onRename,
  buttonClassName = '',
  inputClassName = '',
}: EditableTeamNameProps) {
  return (
    <EditableText
      value={value}
      onCommit={onRename}
      title="Переименовать команду"
      inputLabel="Новое название команды"
      maxLength={60}
      buttonClassName={buttonClassName}
      inputClassName={inputClassName}
    />
  )
}
