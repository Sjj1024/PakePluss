'use client'

import { useState } from 'react'

const inputClass =
    'h-12 w-full rounded-xl border border-zinc-200 bg-white px-4 text-base text-zinc-950 outline-none ring-zinc-400 transition-[box-shadow,border-color] placeholder:text-zinc-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-400/30 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-zinc-500 dark:focus:ring-zinc-500/30'

function IconEye({ className }: { className?: string }) {
    return (
        <svg
            className={className}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
        >
            <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
            <circle cx="12" cy="12" r="2.6" />
        </svg>
    )
}

function IconEyeOff({ className }: { className?: string }) {
    return (
        <svg
            className={className}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
        >
            <path d="M3 3l18 18" />
            <path d="M10.6 10.6A2.6 2.6 0 0 0 12 14.6a2.6 2.6 0 0 0 2.4-1.6" />
            <path d="M6.7 6.9C4.4 8.4 2.8 10.6 2.5 12c0 0 3.5 6.5 9.5 6.5 1.6 0 3-.3 4.3-.8" />
            <path d="M17.4 15.2c1.7-1.1 3.1-2.7 3.6-3.2 0 0-3.5-6.5-9.5-6.5-.9 0-1.7.1-2.5.3" />
        </svg>
    )
}

type PasswordInputProps = {
    id: string
    name?: string
    value: string
    autoComplete: string
    placeholder: string
    invalid?: boolean
    showLabel: string
    hideLabel: string
    onChange: (value: string) => void
}

export function PasswordInput({
    id,
    name = 'password',
    value,
    autoComplete,
    placeholder,
    invalid,
    showLabel,
    hideLabel,
    onChange,
}: PasswordInputProps) {
    const [visible, setVisible] = useState(false)
    const hasValue = value.length > 0

    return (
        <div className="relative">
            <input
                id={id}
                name={name}
                type={hasValue && visible ? 'text' : 'password'}
                autoComplete={autoComplete}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                aria-invalid={invalid}
                className={`${inputClass} ${hasValue ? 'pr-12' : ''}`}
                placeholder={placeholder}
            />
            {hasValue ? (
                <button
                    type="button"
                    className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                    aria-label={visible ? hideLabel : showLabel}
                    title={visible ? hideLabel : showLabel}
                    aria-pressed={visible}
                    onClick={() => setVisible((prev) => !prev)}
                >
                    {visible ? (
                        <IconEyeOff className="h-5 w-5" />
                    ) : (
                        <IconEye className="h-5 w-5" />
                    )}
                </button>
            ) : null}
        </div>
    )
}
