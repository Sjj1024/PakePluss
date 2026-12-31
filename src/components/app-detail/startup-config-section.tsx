'use client'

import { useId, useRef, useState, type ChangeEvent } from 'react'
import {
    formInputClass,
    formLabelClass,
} from '@/components/app-detail/form-field-styles'
import { FormSingleSelect } from '@/components/app-detail/form-single-select'

export const STARTUP_AUTH_MODE_KEYS = [
    'none',
    'always',
    'once',
    'online',
] as const

export type StartupAuthModeKey = (typeof STARTUP_AUTH_MODE_KEYS)[number]

export const STARTUP_AUTH_THEME_KEYS = ['dark', 'light', 'system'] as const

export type StartupAuthThemeKey = (typeof STARTUP_AUTH_THEME_KEYS)[number]

export const STARTUP_PASSWORD_STYLE_KEYS = ['flat', 'card'] as const

export type StartupPasswordStyleKey =
    (typeof STARTUP_PASSWORD_STYLE_KEYS)[number]

export type StartupConfigLabels = {
    splashTitle: string
    splashEnabled: string
    splashImage: string
    splashUpload: string
    splashClear: string
    splashHint: string
    splashDurationLabel: string
    splashDurationPlaceholder: string
    splashDurationUnit: string
    splashClickUrlLabel: string
    splashClickUrlPlaceholder: string
    authModeLabel: string
    authModeNone: string
    authModeAlways: string
    authModeOnce: string
    authModeOnline: string
    authThemeLabel: string
    authThemeDark: string
    authThemeLight: string
    authThemeSystem: string
    passwordStyleLabel: string
    passwordStyleFlat: string
    passwordStyleCard: string
    authTitleLabel: string
    authTitlePlaceholder: string
    passwordPlaceholderLabel: string
    passwordPlaceholderHint: string
    defaultPasswordLabel: string
    defaultPasswordPlaceholder: string
    authButtonLabel: string
    authButtonPlaceholder: string
    authHintLabel: string
    authHintPlaceholder: string
    authErrorLabel: string
    authErrorPlaceholder: string
}

type StartupConfigSectionProps = {
    labels: StartupConfigLabels
    splashImage: string
    splashDisplaySrc: string
    splashDurationMs: number
    splashClickUrl: string
    onSplashImageChange: (image: string) => void
    onSplashDurationMsChange: (ms: number) => void
    onSplashClickUrlChange: (url: string) => void
    /** Auth gate fields stay coming-soon until pack wiring. */
    authDisabled?: boolean
    disabledTitle?: string
}

const cardClass =
    'rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 dark:border-zinc-700 dark:bg-zinc-900'

const cardTitleClass =
    'text-base font-semibold tracking-tight text-zinc-900 dark:text-white'

/** Splash keeps aspect ratio; long edge cap matches Android packager. */
const MAX_SPLASH_SIDE = 1920

function readImageAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result as string)
        reader.onerror = reject
        reader.readAsDataURL(file)
    })
}

function canvasSupportsWebp(): boolean {
    try {
        const probe = document.createElement('canvas')
        probe.width = 1
        probe.height = 1
        return probe.toDataURL('image/webp').startsWith('data:image/webp')
    } catch {
        return false
    }
}

function loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image()
        img.onload = () => resolve(img)
        img.onerror = reject
        img.src = src
    })
}

/** Shrink oversized splash photos before persist so localStorage / APK stay small. */
async function resizeSplashDataUrl(dataUrl: string): Promise<string> {
    try {
        const img = await loadImage(dataUrl)
        const srcW = img.naturalWidth || img.width
        const srcH = img.naturalHeight || img.height
        if (srcW <= 0 || srcH <= 0) return dataUrl
        const maxDim = Math.max(srcW, srcH)
        const scale = maxDim > MAX_SPLASH_SIDE ? MAX_SPLASH_SIDE / maxDim : 1
        const width = Math.max(1, Math.round(srcW * scale))
        const height = Math.max(1, Math.round(srcH * scale))
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) return dataUrl
        ctx.drawImage(img, 0, 0, width, height)
        const mime = canvasSupportsWebp() ? 'image/webp' : 'image/jpeg'
        return canvas.toDataURL(mime, 0.85)
    } catch {
        return dataUrl
    }
}

function SplashPlaceholderIcon({ className }: { className?: string }) {
    return (
        <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            className={className}
            aria-hidden
        >
            <path
                d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-13Z"
                stroke="currentColor"
                strokeWidth="1.5"
            />
            <path
                d="m7.5 15.5 3-3.5 2.2 2.5 3.3-4 3.5 5"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <circle cx="9" cy="9" r="1.25" fill="currentColor" />
        </svg>
    )
}

/**
 * Startup config UI matching Android「启动配置」: splash image / duration / click URL
 * drive packed runtime (empty image skips splash). Auth gate fields stay local.
 */
export function StartupConfigSection({
    labels,
    splashImage,
    splashDisplaySrc,
    splashDurationMs,
    splashClickUrl,
    onSplashImageChange,
    onSplashDurationMsChange,
    onSplashClickUrlChange,
    authDisabled = false,
    disabledTitle,
}: StartupConfigSectionProps) {
    const splashInputId = useId()
    const splashInputRef = useRef<HTMLInputElement>(null)

    const [authMode, setAuthMode] = useState<StartupAuthModeKey>('none')
    const [authTheme, setAuthTheme] = useState<StartupAuthThemeKey>('system')
    const [passwordStyle, setPasswordStyle] =
        useState<StartupPasswordStyleKey>('flat')
    const [authTitle, setAuthTitle] = useState('')
    const [passwordPlaceholder, setPasswordPlaceholder] = useState('')
    const [defaultPassword, setDefaultPassword] = useState('')
    const [authButtonText, setAuthButtonText] = useState('')
    const [authHint, setAuthHint] = useState('')
    const [authError, setAuthError] = useState('')

    const authModeOptions = [
        { value: 'none', label: labels.authModeNone },
        { value: 'always', label: labels.authModeAlways },
        { value: 'once', label: labels.authModeOnce },
        { value: 'online', label: labels.authModeOnline },
    ]
    const authThemeOptions = [
        { value: 'dark', label: labels.authThemeDark },
        { value: 'light', label: labels.authThemeLight },
        { value: 'system', label: labels.authThemeSystem },
    ]
    const passwordStyleOptions = [
        { value: 'flat', label: labels.passwordStyleFlat },
        { value: 'card', label: labels.passwordStyleCard },
    ]

    const previewSrc = splashImage.trim() ? splashDisplaySrc.trim() : ''

    async function handleSplashChange(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file || !file.type.startsWith('image/')) return
        const dataUrl = await readImageAsDataUrl(file)
        onSplashImageChange(await resizeSplashDataUrl(dataUrl))
    }

    function clearSplash() {
        onSplashImageChange('')
    }

    return (
        <div className="flex w-full flex-col gap-5">
            <section
                className={cardClass}
                aria-labelledby="startup-splash-title"
            >
                <h3 id="startup-splash-title" className={cardTitleClass}>
                    {labels.splashTitle}
                </h3>
                <div className="mt-4 flex flex-col gap-5">
                    <div className="flex min-w-0 items-center gap-3">
                        <span className={`${formLabelClass} shrink-0`}>
                            {labels.splashImage}
                        </span>
                        <div className="ml-auto flex min-w-0 items-center gap-3">
                            <input
                                ref={splashInputRef}
                                id={splashInputId}
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="sr-only"
                                onChange={handleSplashChange}
                            />
                            <button
                                type="button"
                                className={`flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-700 ${
                                    previewSrc
                                        ? 'bg-zinc-100 dark:bg-zinc-950'
                                        : 'bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500'
                                }`}
                                aria-label={labels.splashUpload}
                                title={labels.splashHint}
                                onClick={() => splashInputRef.current?.click()}
                            >
                                {previewSrc ? (
                                    <img
                                        src={previewSrc}
                                        alt=""
                                        className="h-full w-full object-cover"
                                    />
                                ) : (
                                    <SplashPlaceholderIcon />
                                )}
                            </button>
                            {splashImage.trim() ? (
                                <button
                                    type="button"
                                    className="shrink-0 text-sm font-medium text-red-600 transition-colors hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
                                    onClick={clearSplash}
                                >
                                    {labels.splashClear}
                                </button>
                            ) : null}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                        <div className="flex flex-col gap-2">
                            <label
                                htmlFor="startup-splash-duration"
                                className={formLabelClass}
                            >
                                {labels.splashDurationLabel}
                            </label>
                            <div className="flex items-center gap-2">
                                <input
                                    id="startup-splash-duration"
                                    type="number"
                                    min={0}
                                    step={1}
                                    inputMode="numeric"
                                    value={splashDurationMs}
                                    onChange={(e) =>
                                        onSplashDurationMsChange(
                                            Math.max(
                                                0,
                                                Number(e.target.value) || 0,
                                            ),
                                        )
                                    }
                                    className={formInputClass}
                                    placeholder={
                                        labels.splashDurationPlaceholder
                                    }
                                    autoComplete="off"
                                />
                                <span className="shrink-0 text-sm text-zinc-500 dark:text-zinc-400">
                                    {labels.splashDurationUnit}
                                </span>
                            </div>
                        </div>
                        <div className="flex flex-col gap-2">
                            <label
                                htmlFor="startup-splash-click-url"
                                className={formLabelClass}
                            >
                                {labels.splashClickUrlLabel}
                            </label>
                            <input
                                id="startup-splash-click-url"
                                type="url"
                                inputMode="url"
                                value={splashClickUrl}
                                onChange={(e) =>
                                    onSplashClickUrlChange(e.target.value)
                                }
                                className={formInputClass}
                                placeholder={labels.splashClickUrlPlaceholder}
                                autoComplete="off"
                            />
                        </div>
                    </div>
                </div>
            </section>

            <section className={cardClass}>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                    <div className="flex flex-col gap-2">
                        <span
                            className={`${formLabelClass}${authDisabled ? ' opacity-60' : ''}`}
                        >
                            {labels.authModeLabel}
                        </span>
                        <FormSingleSelect
                            aria-label={labels.authModeLabel}
                            options={authModeOptions}
                            value={authMode}
                            disabled={authDisabled}
                            onChange={(value) =>
                                setAuthMode(value as StartupAuthModeKey)
                            }
                        />
                    </div>
                    <div className="flex flex-col gap-2">
                        <span
                            className={`${formLabelClass}${authDisabled ? ' opacity-60' : ''}`}
                        >
                            {labels.authThemeLabel}
                        </span>
                        <FormSingleSelect
                            aria-label={labels.authThemeLabel}
                            options={authThemeOptions}
                            value={authTheme}
                            disabled={authDisabled}
                            onChange={(value) =>
                                setAuthTheme(value as StartupAuthThemeKey)
                            }
                        />
                    </div>
                    <div className="flex flex-col gap-2">
                        <span
                            className={`${formLabelClass}${authDisabled ? ' opacity-60' : ''}`}
                        >
                            {labels.passwordStyleLabel}
                        </span>
                        <FormSingleSelect
                            aria-label={labels.passwordStyleLabel}
                            options={passwordStyleOptions}
                            value={passwordStyle}
                            disabled={authDisabled}
                            onChange={(value) =>
                                setPasswordStyle(
                                    value as StartupPasswordStyleKey,
                                )
                            }
                        />
                    </div>
                </div>
            </section>

            <section className={cardClass}>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    <div className="flex flex-col gap-2">
                        <label
                            htmlFor="startup-auth-title"
                            className={`${formLabelClass}${authDisabled ? ' opacity-60' : ''}`}
                        >
                            {labels.authTitleLabel}
                        </label>
                        <input
                            id="startup-auth-title"
                            type="text"
                            value={authTitle}
                            onChange={(e) => setAuthTitle(e.target.value)}
                            className={formInputClass}
                            placeholder={labels.authTitlePlaceholder}
                            autoComplete="off"
                            disabled={authDisabled}
                            title={authDisabled ? disabledTitle : undefined}
                        />
                    </div>
                    <div className="flex flex-col gap-2">
                        <label
                            htmlFor="startup-password-placeholder"
                            className={`${formLabelClass}${authDisabled ? ' opacity-60' : ''}`}
                        >
                            {labels.passwordPlaceholderLabel}
                        </label>
                        <input
                            id="startup-password-placeholder"
                            type="text"
                            value={passwordPlaceholder}
                            onChange={(e) =>
                                setPasswordPlaceholder(e.target.value)
                            }
                            className={formInputClass}
                            placeholder={labels.passwordPlaceholderHint}
                            autoComplete="off"
                            disabled={authDisabled}
                            title={authDisabled ? disabledTitle : undefined}
                        />
                    </div>
                    <div className="flex flex-col gap-2">
                        <label
                            htmlFor="startup-default-password"
                            className={`${formLabelClass}${authDisabled ? ' opacity-60' : ''}`}
                        >
                            {labels.defaultPasswordLabel}
                        </label>
                        <input
                            id="startup-default-password"
                            type="password"
                            value={defaultPassword}
                            onChange={(e) => setDefaultPassword(e.target.value)}
                            className={formInputClass}
                            placeholder={labels.defaultPasswordPlaceholder}
                            autoComplete="new-password"
                            disabled={authDisabled}
                            title={authDisabled ? disabledTitle : undefined}
                        />
                    </div>
                    <div className="flex flex-col gap-2">
                        <label
                            htmlFor="startup-auth-button"
                            className={`${formLabelClass}${authDisabled ? ' opacity-60' : ''}`}
                        >
                            {labels.authButtonLabel}
                        </label>
                        <input
                            id="startup-auth-button"
                            type="text"
                            value={authButtonText}
                            onChange={(e) => setAuthButtonText(e.target.value)}
                            className={formInputClass}
                            placeholder={labels.authButtonPlaceholder}
                            autoComplete="off"
                            disabled={authDisabled}
                            title={authDisabled ? disabledTitle : undefined}
                        />
                    </div>
                    <div className="flex flex-col gap-2">
                        <label
                            htmlFor="startup-auth-hint"
                            className={`${formLabelClass}${authDisabled ? ' opacity-60' : ''}`}
                        >
                            {labels.authHintLabel}
                        </label>
                        <input
                            id="startup-auth-hint"
                            type="text"
                            value={authHint}
                            onChange={(e) => setAuthHint(e.target.value)}
                            className={formInputClass}
                            placeholder={labels.authHintPlaceholder}
                            autoComplete="off"
                            disabled={authDisabled}
                            title={authDisabled ? disabledTitle : undefined}
                        />
                    </div>
                    <div className="flex flex-col gap-2">
                        <label
                            htmlFor="startup-auth-error"
                            className={`${formLabelClass}${authDisabled ? ' opacity-60' : ''}`}
                        >
                            {labels.authErrorLabel}
                        </label>
                        <input
                            id="startup-auth-error"
                            type="text"
                            value={authError}
                            onChange={(e) => setAuthError(e.target.value)}
                            className={formInputClass}
                            placeholder={labels.authErrorPlaceholder}
                            autoComplete="off"
                            disabled={authDisabled}
                            title={authDisabled ? disabledTitle : undefined}
                        />
                    </div>
                </div>
            </section>
        </div>
    )
}
