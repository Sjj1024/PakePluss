export const formLabelClass =
    'text-sm font-medium text-zinc-800 dark:text-zinc-200'

export const formInputClass =
    'h-12 w-full rounded-xl border border-zinc-200 bg-white px-4 text-base text-zinc-950 outline-none ring-zinc-400 transition-[box-shadow,border-color] placeholder:text-zinc-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-400/30 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-zinc-500 dark:focus:ring-zinc-500/30'

/** Bordered shell for an input that has a trailing control inside. */
export const formInputShellClass =
    'flex h-12 w-full items-center rounded-xl border border-zinc-200 bg-white pr-1.5 ring-zinc-400 transition-[box-shadow,border-color] focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-400/30 dark:border-zinc-700 dark:bg-zinc-900 dark:focus-within:border-zinc-500 dark:focus-within:ring-zinc-500/30'

export const formInputInnerClass =
    'h-full min-w-0 flex-1 bg-transparent px-4 text-base text-zinc-950 outline-none placeholder:text-zinc-400 disabled:cursor-not-allowed disabled:opacity-60 dark:text-zinc-50 dark:placeholder:text-zinc-500'

/** Icon button inside the trailing edge of a text field. */
export function formInputSuffixButtonClass(active?: boolean) {
    return [
        'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors',
        'disabled:cursor-not-allowed disabled:opacity-60',
        active
            ? 'bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100'
            : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200',
    ].join(' ')
}

/** Number fields for window size (width × height); grow to fill the row. */
export const windowSizeInputClass =
    'h-12 min-w-0 flex-1 rounded-xl border border-zinc-200 bg-white px-3 text-left text-base text-zinc-950 outline-none ring-zinc-400 transition-[box-shadow,border-color] focus:border-blue-400 focus:ring-2 focus:ring-blue-400/30 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50 dark:focus:border-zinc-500 dark:focus:ring-zinc-500/30 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none'

export const formErrorClass = 'text-sm text-red-600 dark:text-red-400'

/** Drawn in globals.css so checked state stays blue when the window is inactive. */
export const formCheckboxClass =
    'form-checkbox h-4 w-4 shrink-0 disabled:cursor-not-allowed disabled:opacity-60'

export function formRadioClass(isTauri: boolean) {
    return `${isTauri ? 'h-5 w-5' : 'h-4 w-4'} shrink-0 border-zinc-300 text-blue-600 focus:ring-blue-500/30 dark:border-zinc-600`
}
