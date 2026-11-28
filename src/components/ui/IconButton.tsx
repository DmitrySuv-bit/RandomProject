import type { ButtonHTMLAttributes } from 'react'

type IconButtonVariant = 'default' | 'danger'

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: IconButtonVariant
}

const VARIANT_STYLES: Record<IconButtonVariant, string> = {
  // slate-500, а не 400: иконка 400-го на белом даёт 2.6:1 — ниже порога 3:1 для графических элементов
  default:
    'text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-700/60 dark:hover:text-slate-200',
  danger:
    'text-slate-500 hover:bg-rose-100 hover:text-rose-600 focus-visible:ring-rose-500/70 dark:text-slate-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-400',
}

/** Компактная кнопка-иконка для таблиц и карточек */
export function IconButton({ variant = 'default', className = '', ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      className={`rounded-lg p-1.5 text-base leading-none transition-all duration-150 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/70 disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 disabled:hover:bg-transparent disabled:hover:text-slate-400 dark:disabled:hover:bg-transparent dark:disabled:hover:text-slate-400 ${VARIANT_STYLES[variant]} ${className}`}
      {...rest}
    />
  )
}
