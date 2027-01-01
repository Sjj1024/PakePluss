'use client'

import {
    useCallback,
    useEffect,
    useRef,
    useState,
    useSyncExternalStore,
    type ReactNode,
} from 'react'
import { AccountAuthPanel } from '@/components/account/account-auth-panel'
import { MessageDialog } from '@/components/message-dialog'
import { ToastMessage } from '@/components/toast-message'
import { useTauriDesktop } from '@/hooks/use-tauri-desktop'
import {
    AuthApiError,
    DEFAULT_AVATAR_SEED_URL,
    resolveDefaultAvatarUrl,
    updateCurrentUser,
} from '@/lib/auth-api'
import { getAuthDisplayName, type AuthUser } from '@/lib/auth-types'
import type { AccountSectionId } from '@/lib/account-nav'
import { sectionTitle } from '@/lib/account-nav'
import {
    clearAuthSession,
    getAuthToken,
    setAuthSession,
} from '@/lib/auth-token'
import {
    ENVIRONMENT_TOOLCHAIN,
    getLocalStorageUsageBytes,
    type EnvironmentToolchainKey,
} from '@/lib/environment-toolchain'
import { formatBytes } from '@/lib/format-bytes'
import {
    ACCOUNT_STRINGS,
    formatAccountTemplate,
    type AccountStrings,
} from '@/locales/account'
import { selectLocale, useLocaleStore } from '@/stores/locale-store'
import { usePackStore } from '@/stores/pack-store'
import {
    selectSetProjects,
    useProjectStore,
} from '@/stores/project-store'
import {
    selectFeatureEnabled,
    useRemoteConfigStore,
} from '@/stores/remote-config-store'
import { APP_ICON_PLACEHOLDER_SRC } from '@/lib/app-icon-render'
import { unlockDevtoolsHotkeys } from '@/lib/devtools-hotkey'

const TOOLCHAIN_LABELS: Record<
    EnvironmentToolchainKey,
    keyof AccountStrings
> = {
    rust: 'labelRust',
    node: 'labelNode',
    npm: 'labelNpm',
    java: 'labelJava',
    python: 'labelPython',
    cpp: 'labelCpp',
}

const btnSecondary =
    'inline-flex h-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'

const btnSecondaryWeb =
    'inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 px-4 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-200/80 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'

const cardClass =
    'rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 sm:p-6'

const webCardClass =
    'rounded-2xl bg-zinc-50/70 p-5 dark:bg-zinc-900/30 sm:p-6'

function surfaceClass(isTauri: boolean) {
    return isTauri ? cardClass : webCardClass
}

type AccountSectionPanelProps = {
    section: AccountSectionId
    authUser: AuthUser | null
    authReady?: boolean
}

function PanelShell({
    title,
    description,
    children,
    hideTitle = false,
}: {
    title: string
    description?: string
    children?: ReactNode
    hideTitle?: boolean
}) {
    return (
        <div className="min-w-0">
            {!hideTitle ? (
                <>
                    <h2 className="text-xl font-semibold tracking-tight text-zinc-950 sm:text-2xl dark:text-zinc-50">
                        {title}
                    </h2>
                    {description ? (
                        <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                            {description}
                        </p>
                    ) : null}
                </>
            ) : null}
            {children ? (
                <div className={hideTitle ? '' : 'mt-6'}>{children}</div>
            ) : null}
        </div>
    )
}

function InfoCard({
    label,
    value,
    mono = false,
    isTauri = true,
}: {
    label: string
    value: string
    mono?: boolean
    isTauri?: boolean
}) {
    return (
        <dl className={surfaceClass(isTauri)}>
            <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                {label}
            </dt>
            <dd
                className={`mt-2 text-sm text-zinc-900 dark:text-zinc-100 ${mono ? 'break-all font-mono text-xs sm:text-sm' : ''}`}
            >
                {value}
            </dd>
        </dl>
    )
}

function InfoRow({
    label,
    value,
    bordered = true,
}: {
    label: string
    value: string
    bordered?: boolean
}) {
    return (
        <div
            className={
                bordered
                    ? 'flex flex-col gap-1 border-b border-zinc-100 py-4 last:border-0 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800'
                    : 'flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between'
            }
        >
            <dt className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
                {label}
            </dt>
            <dd className="text-sm text-zinc-900 dark:text-zinc-100">
                {value}
            </dd>
        </div>
    )
}

/** OAuth provider bind row — UI only for now; wire APIs later. */
function BindingStatusRow({
    label,
    bound,
    statusBound,
    actionBind,
    actionUnbind,
    bordered = true,
    isTauri = true,
    disabled = false,
    disabledTitle,
}: {
    label: string
    bound: boolean
    statusBound: string
    actionBind: string
    actionUnbind: string
    bordered?: boolean
    isTauri?: boolean
    disabled?: boolean
    disabledTitle?: string
}) {
    // Compact secondary style so row height matches InfoRow text rows.
    const actionBtnClass = isTauri
        ? 'inline-flex h-6 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
        : 'inline-flex h-6 shrink-0 items-center justify-center rounded-lg bg-zinc-100 px-3 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-200/80 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'

    return (
        <div
            className={
                bordered
                    ? 'flex flex-col gap-1 border-b border-zinc-100 py-4 last:border-0 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800'
                    : 'flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between'
            }
        >
            <dt className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
                {label}
            </dt>
            <dd className="flex items-center gap-3">
                {bound ? (
                    <>
                        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                            {statusBound}
                        </span>
                        <button
                            type="button"
                            className={actionBtnClass}
                            disabled={disabled}
                            title={disabled ? disabledTitle : undefined}
                            onClick={() => {
                                if (disabled) return
                                // Placeholder: unbind API not wired yet.
                            }}
                        >
                            {actionUnbind}
                        </button>
                    </>
                ) : (
                    <button
                        type="button"
                        className={actionBtnClass}
                        disabled={disabled}
                        title={disabled ? disabledTitle : undefined}
                        onClick={() => {
                            if (disabled) return
                            // Placeholder: bind API not wired yet.
                        }}
                    >
                        {actionBind}
                    </button>
                )}
            </dd>
        </div>
    )
}

function UserAvatarLarge({
    name,
    avatarUrl,
}: {
    name: string
    avatarUrl: string | null
}) {
    const [imgFailed, setImgFailed] = useState(false)
    const src = avatarUrl?.trim() || DEFAULT_AVATAR_SEED_URL
    const showImage = !imgFailed

    useEffect(() => {
        setImgFailed(false)
    }, [src])

    if (!showImage) {
        return (
            <div
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-lg font-semibold text-zinc-500 shadow-sm sm:h-20 sm:w-20 dark:bg-zinc-800 dark:text-zinc-300"
                aria-hidden
            >
                {(name.trim().charAt(0) || '?').toUpperCase()}
            </div>
        )
    }

    return (
        <img
            src={src}
            alt={name}
            className="h-16 w-16 shrink-0 rounded-full object-cover shadow-sm sm:h-20 sm:w-20"
            onError={() => setImgFailed(true)}
        />
    )
}

function EditableNickname({
    value,
    disabled,
    title,
    className,
    inputClassName,
    onSave,
}: {
    value: string
    disabled?: boolean
    title: string
    className?: string
    inputClassName?: string
    onSave: (next: string) => void | Promise<void>
}) {
    const [editing, setEditing] = useState(false)
    const [draft, setDraft] = useState(value)
    const inputRef = useRef<HTMLInputElement>(null)
    const commitLockRef = useRef(false)

    useEffect(() => {
        if (!editing) setDraft(value)
    }, [value, editing])

    useEffect(() => {
        if (!editing) return
        const el = inputRef.current
        if (!el) return
        el.focus()
        el.select()
    }, [editing])

    function startEdit() {
        if (disabled) return
        setDraft(value)
        setEditing(true)
    }

    function cancelEdit() {
        commitLockRef.current = false
        setDraft(value)
        setEditing(false)
    }

    async function commitEdit() {
        if (commitLockRef.current) return
        commitLockRef.current = true
        const next = draft.trim()
        if (next === value.trim()) {
            cancelEdit()
            return
        }
        setEditing(false)
        try {
            await onSave(next)
        } finally {
            commitLockRef.current = false
        }
    }

    if (editing) {
        return (
            <input
                ref={inputRef}
                type="text"
                value={draft}
                disabled={disabled}
                aria-label={title}
                className={
                    inputClassName ??
                    'w-full min-w-0 rounded-lg border border-blue-300 bg-white px-2 py-1 text-sm text-zinc-900 outline-none ring-2 ring-blue-500/30 dark:border-blue-600 dark:bg-zinc-900 dark:text-zinc-100'
                }
                onChange={(e) => setDraft(e.target.value)}
                onBlur={() => {
                    void commitEdit()
                }}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault()
                        ;(e.target as HTMLInputElement).blur()
                    } else if (e.key === 'Escape') {
                        e.preventDefault()
                        cancelEdit()
                    }
                }}
            />
        )
    }

    return (
        <span
            role="button"
            tabIndex={0}
            title={title}
            className={
                className ??
                'cursor-text rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40'
            }
            onDoubleClick={startEdit}
            onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'F2') {
                    e.preventDefault()
                    startEdit()
                }
            }}
        >
            {value}
        </span>
    )
}

async function copyText(value: string) {
    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(value)
            return
        }
    } catch {
        // Unfocused documents / missing permission — fall back to execCommand.
    }
    const input = document.createElement('textarea')
    input.value = value
    input.setAttribute('readonly', '')
    input.style.position = 'fixed'
    input.style.left = '-9999px'
    document.body.appendChild(input)
    input.select()
    const copied = document.execCommand('copy')
    document.body.removeChild(input)
    if (!copied) {
        throw new Error('copy failed')
    }
}

function ProfileSection({
    authUser,
    authReady,
    t,
}: {
    authUser: AuthUser | null
    authReady: boolean
    t: AccountStrings
}) {
    const isTauri = useTauriDesktop()
    const featureEnabled = useRemoteConfigStore(selectFeatureEnabled)
    const setProjects = useProjectStore(selectSetProjects)
    const resetPack = usePackStore((s) => s.reset)
    const [saving, setSaving] = useState(false)
    const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
    const [toast, setToast] = useState<{ open: boolean; message: string }>({
        open: false,
        message: '',
    })

    const showToast = useCallback((message: string) => {
        setToast({ open: true, message })
    }, [])

    function handleLogoutClick() {
        setLogoutConfirmOpen(true)
    }

    function handleLogoutConfirm() {
        // Clear local apps + session; keep theme / locale preferences.
        setProjects([])
        resetPack()
        clearAuthSession()
        setLogoutConfirmOpen(false)
    }

    async function handleNicknameSave(nextNickname: string) {
        const nickname = nextNickname.trim()
        if (!nickname) {
            showToast(t.nicknameEmpty)
            return
        }
        if (!authUser) return

        const token = getAuthToken()
        if (!token) {
            showToast(t.nicknameSaveFailed)
            return
        }

        setSaving(true)
        try {
            const avatar = await resolveDefaultAvatarUrl()
            const updated = await updateCurrentUser(token, {
                nickname,
                avatar,
            })
            setAuthSession({ token, user: updated })
            showToast(t.nicknameSaveSuccess)
        } catch (err) {
            const message =
                err instanceof AuthApiError
                    ? err.message
                    : t.nicknameSaveFailed
            showToast(message)
        } finally {
            setSaving(false)
        }
    }

    if (!authReady) {
        return (
            <PanelShell
                title={t.sectionProfile}
                description={t.profileLoading}
                hideTitle={isTauri}
            />
        )
    }

    if (!authUser) {
        return <AccountAuthPanel />
    }

    const displayName = getAuthDisplayName(authUser)
    const nicknameInputClass =
        'w-full min-w-0 max-w-xs rounded-lg border border-blue-300 bg-white px-2 py-0.5 text-xl font-semibold tracking-tight text-zinc-950 outline-none ring-2 ring-blue-500/30 sm:text-2xl dark:border-blue-600 dark:bg-zinc-900 dark:text-zinc-50'

    return (
        <div className="min-w-0">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                    <UserAvatarLarge
                        name={displayName}
                        avatarUrl={authUser.avatar}
                    />
                    <div className="min-w-0">
                        <h2 className="min-w-0 text-xl font-semibold tracking-tight text-zinc-950 sm:text-2xl dark:text-zinc-50">
                            <EditableNickname
                                value={displayName}
                                disabled={saving}
                                title={t.nicknameEditHint}
                                className="inline-block max-w-full cursor-text truncate rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                                inputClassName={nicknameInputClass}
                                onSave={handleNicknameSave}
                            />
                        </h2>
                        <button
                            type="button"
                            title={t.emailCopyHint}
                            aria-label={t.emailCopyHint}
                            className="mt-1 block max-w-full cursor-pointer truncate rounded-sm text-left text-sm text-zinc-500 outline-none transition-colors hover:text-zinc-800 focus-visible:ring-2 focus-visible:ring-blue-500/40 dark:text-zinc-400 dark:hover:text-zinc-200"
                            onClick={() => {
                                const email = authUser.email.trim()
                                if (!email) return
                                void copyText(email)
                                    .then(() => showToast(t.emailCopied))
                                    .catch(() => showToast(t.emailCopyFailed))
                            }}
                        >
                            {authUser.email}
                        </button>
                    </div>
                </div>
                <button
                    type="button"
                    className={isTauri ? btnSecondary : btnSecondaryWeb}
                    onClick={handleLogoutClick}
                    disabled={saving}
                >
                    {t.logout}
                </button>
            </div>
            <dl
                className={`${surfaceClass(isTauri)} mt-6 ${
                    isTauri
                        ? ''
                        : 'divide-y divide-zinc-200/60 dark:divide-zinc-800/60'
                }`}
            >
                <InfoRow
                    label={t.labelRole}
                    value={authUser.role}
                    bordered={isTauri}
                />
                {authUser.status !== undefined ? (
                    <InfoRow
                        label={t.labelStatus}
                        value={String(authUser.status)}
                        bordered={isTauri}
                    />
                ) : null}
                {authUser.points > 0 ? (
                    <InfoRow
                        label={t.labelPoints}
                        value={String(authUser.points)}
                        bordered={isTauri}
                    />
                ) : null}
                <BindingStatusRow
                    label={t.labelGoogleBind}
                    bound={false}
                    statusBound={t.bindStatusBound}
                    actionBind={t.bindActionBind}
                    actionUnbind={t.bindActionUnbind}
                    bordered={isTauri}
                    isTauri={isTauri}
                    disabled={!featureEnabled.googleBind}
                    disabledTitle={t.authFeatureDisabled}
                />
                <BindingStatusRow
                    label={t.labelGithubBind}
                    bound={false}
                    statusBound={t.bindStatusBound}
                    actionBind={t.bindActionBind}
                    actionUnbind={t.bindActionUnbind}
                    bordered={isTauri}
                    isTauri={isTauri}
                    disabled={!featureEnabled.githubBind}
                    disabledTitle={t.authFeatureDisabled}
                />
                {authUser.created_at ? (
                    <InfoRow
                        label={t.labelCreatedAt}
                        value={new Date(authUser.created_at).toLocaleString()}
                        bordered={isTauri}
                    />
                ) : null}
            </dl>
            {saving ? (
                <p className="mt-3 text-sm text-zinc-500 dark:text-zinc-400">
                    {t.nicknameSaving}
                </p>
            ) : null}
            <ToastMessage
                open={toast.open}
                message={toast.message}
                onClose={() => setToast((prev) => ({ ...prev, open: false }))}
            />
            <MessageDialog
                open={logoutConfirmOpen}
                title={t.logoutConfirmTitle}
                message={t.logoutConfirmMessage}
                cancelLabel={t.cancel}
                confirmLabel={t.confirm}
                confirmDanger
                onClose={() => setLogoutConfirmOpen(false)}
                onConfirm={handleLogoutConfirm}
            />
        </div>
    )
}

function subscribeLocalStorage(onStoreChange: () => void) {
    window.addEventListener('storage', onStoreChange)
    return () => window.removeEventListener('storage', onStoreChange)
}

function getLocalStorageUsageLabel() {
    return formatBytes(getLocalStorageUsageBytes())
}

function EnvironmentSection({ t }: { t: AccountStrings }) {
    const isTauri = useTauriDesktop()
    const webStoreUsage = useSyncExternalStore(
        subscribeLocalStorage,
        getLocalStorageUsageLabel,
        () => '0 B',
    )

    return (
        <PanelShell
            title={t.sectionEnvironment}
            description={
                isTauri ? t.environmentDescDesktop : t.environmentDescWeb
            }
            hideTitle={isTauri}
        >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {ENVIRONMENT_TOOLCHAIN.map((item) => (
                    <InfoCard
                        key={item.key}
                        label={t[TOOLCHAIN_LABELS[item.key]]}
                        value={item.version}
                        mono
                        isTauri={isTauri}
                    />
                ))}
                <InfoCard
                    label={t.labelWebStore}
                    value={webStoreUsage}
                    mono
                    isTauri={isTauri}
                />
                {isTauri ? (
                    <InfoCard
                        label={t.labelAppVersion}
                        value="0.1.0"
                        isTauri={isTauri}
                    />
                ) : null}
            </div>
        </PanelShell>
    )
}

function PlaceholderSection({
    section,
    t,
}: {
    section: AccountSectionId
    t: AccountStrings
}) {
    const isTauri = useTauriDesktop()
    const title = sectionTitle(section, t)
    const isPhoneApi = section.startsWith('phone-api-')
    const description = isPhoneApi
        ? t.phoneApiPlaceholderDesc
        : t.tauriApiPlaceholderDesc
    const body = isPhoneApi
        ? formatAccountTemplate(t.phoneApiPlaceholderBody, { title })
        : t.tauriApiPlaceholderBody

    return (
        <PanelShell title={title} description={description} hideTitle={isTauri}>
            <div
                className={`${surfaceClass(isTauri)} text-sm text-zinc-600 dark:text-zinc-400`}
            >
                {body}
            </div>
        </PanelShell>
    )
}

/** Max gap between clicks to count as consecutive (ms). */
const DEVTOOLS_CLICK_WINDOW_MS = 1000

function AboutSection({ t }: { t: AccountStrings }) {
    const isDesktop = useTauriDesktop()
    const debugEnabled = useRemoteConfigStore(selectFeatureEnabled).debug
    const logoClickCountRef = useRef(0)
    const logoClickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
        null
    )
    const aboutLinks = [
        {
            label: t.aboutLinkWebsite,
            href: 'https://pacbao.com',
            text: 'https://pacbao.com',
        },
        {
            label: t.aboutLinkTutorial,
            href: 'https://github.com/coleomo/PacBao',
            text: 'https://github.com/coleomo/PacBao',
        },
        {
            label: t.aboutLinkOpenSource,
            href: 'https://github.com/coleomo/PacBao',
            text: 'https://github.com/coleomo/PacBao',
        },
    ] as const

    function handleLogoClick() {
        // Remote `featureEnabled.debug` must be true to unlock DevTools hotkeys.
        if (!isDesktop || !debugEnabled) return

        logoClickCountRef.current += 1
        if (logoClickTimerRef.current) {
            clearTimeout(logoClickTimerRef.current)
        }

        if (logoClickCountRef.current >= 3) {
            logoClickCountRef.current = 0
            unlockDevtoolsHotkeys()
            return
        }

        logoClickTimerRef.current = setTimeout(() => {
            logoClickCountRef.current = 0
            logoClickTimerRef.current = null
        }, DEVTOOLS_CLICK_WINDOW_MS)
    }

    useEffect(() => {
        return () => {
            if (logoClickTimerRef.current) {
                clearTimeout(logoClickTimerRef.current)
            }
        }
    }, [])

    return (
        <PanelShell title={t.sectionAbout} hideTitle={isDesktop}>
            <div className="mx-auto flex max-w-2xl flex-col items-center px-2 py-4 text-center sm:py-8">
                <img
                    src={APP_ICON_PLACEHOLDER_SRC}
                    alt="PacBao"
                    width={96}
                    height={96}
                    className="h-24 w-24 select-none rounded-2xl object-cover"
                    draggable={false}
                    onClick={handleLogoClick}
                />
                <h2 className="mt-5 font-serif text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                    PacBao
                </h2>
                <p className="mt-5 text-sm leading-7 text-zinc-600 dark:text-zinc-400 sm:text-[15px]">
                    {t.aboutBody}
                </p>

                <div className="mt-8 w-full space-y-3 text-sm sm:text-[15px]">
                    {aboutLinks.map((item) => (
                        <p key={item.label} className="leading-6">
                            <span className="font-medium text-zinc-900 dark:text-zinc-100">
                                {item.label}：
                            </span>
                            <a
                                href={item.href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="break-all text-blue-600 hover:underline dark:text-blue-400"
                            >
                                {item.text}
                            </a>
                        </p>
                    ))}
                    <p className="leading-6">
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">
                            {t.aboutFollowUs}：
                        </span>
                        {[
                            {
                                label: 'GitHub',
                                href: 'https://github.com/coleomo/PacBao',
                            },
                            {
                                label: 'Bilibili',
                                href: 'https://space.bilibili.com/405719127',
                            },
                            {
                                label: 'Twitter(X)',
                                href: 'https://x.com/1024xiaoshen',
                            },
                            {
                                label: 'Youtube',
                                href: 'https://www.youtube.com/@1024xiaoshen',
                            },
                            {
                                label: 'CSDN',
                                href: 'https://xiaoshen.blog.csdn.net/',
                            },
                            {
                                label: '掘金',
                                href: 'https://juejin.cn/user/70007368988926',
                            },
                        ].map((item, index) => (
                            <span key={item.href}>
                                {index > 0 ? (
                                    <span className="text-zinc-400 dark:text-zinc-500">
                                        {' · '}
                                    </span>
                                ) : null}
                                <a
                                    href={item.href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-blue-600 hover:underline dark:text-blue-400"
                                >
                                    {item.label}
                                </a>
                            </span>
                        ))}
                    </p>
                </div>

                <div className="mt-10 w-full">
                    <h3 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
                        {t.aboutSponsorTitle}
                    </h3>
                    <p className="mt-3 text-sm leading-7 text-zinc-600 dark:text-zinc-400 sm:text-[15px]">
                        {t.aboutSponsorBody}
                    </p>
                </div>
            </div>
        </PanelShell>
    )
}

export function AccountSectionPanel({
    section,
    authUser,
    authReady = true,
}: AccountSectionPanelProps) {
    const locale = useLocaleStore(selectLocale)
    const t = ACCOUNT_STRINGS[locale]

    if (section === 'profile') {
        return (
            <ProfileSection
                authUser={authUser}
                authReady={authReady}
                t={t}
            />
        )
    }
    if (section === 'environment') {
        return <EnvironmentSection t={t} />
    }
    if (section === 'about') {
        return <AboutSection t={t} />
    }
    return <PlaceholderSection section={section} t={t} />
}
