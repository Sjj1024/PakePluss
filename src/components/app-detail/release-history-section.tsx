'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { DownloadQrCode } from '@/components/app-detail/download-qr-code'
import { MessageDialog } from '@/components/message-dialog'
import { ToastMessage } from '@/components/toast-message'
import { formatBytes } from '@/lib/format-bytes'
import { FileApiError, isCloudFileUrl } from '@/lib/file-api'
import { revealPath } from '@/lib/pack-api'
import { createDefaultDownloadUrlConfig } from '@/lib/app-config'
import { updateProject } from '@/lib/project-api'
import {
    deletePackedReleaseCloudFile,
    downloadUrlKeyForAppType,
    getHostInfo,
    uploadPackedRelease,
} from '@/lib/release-upload'
import type { AppRelease, AppReleaseTypeLabels } from '@/lib/release-types'
import type { HomeLocale } from '@/locales/home'
import { EMPTY_RELEASES, usePackHistoryStore } from '@/stores/pack-history-store'
import { useProjectStore } from '@/stores/project-store'

const iconBtnClass =
    'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 transition-colors hover:border-zinc-300 hover:bg-zinc-100 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700/80 dark:bg-zinc-900/60 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-200'

const iconBtnDangerClass =
    `${iconBtnClass} hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:hover:border-red-900 dark:hover:bg-red-950/40 dark:hover:text-red-400`

function IconFolder({ className }: { className?: string }) {
    return (
        <svg
            className={className}
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
        >
            <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
        </svg>
    )
}

function IconDownload({ className }: { className?: string }) {
    return (
        <svg
            className={className}
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
        >
            <path d="M12 3v12" />
            <path d="m7 11 5 5 5-5" />
            <path d="M5 21h14" />
        </svg>
    )
}

function IconTrash({ className }: { className?: string }) {
    return (
        <svg
            className={className}
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
        >
            <path d="M4 7h16" />
            <path d="M10 11v6M14 11v6" />
            <path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" />
            <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
        </svg>
    )
}

function IconQrCode({ className }: { className?: string }) {
    return (
        <svg
            className={className}
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
        >
            <rect x="3" y="3" width="7" height="7" rx="1" />
            <rect x="14" y="3" width="7" height="7" rx="1" />
            <rect x="3" y="14" width="7" height="7" rx="1" />
            <path d="M7 7h.01" />
            <path d="M7 17h.01" />
            <path d="M17 7h.01" />
            <path d="M14 14h3" />
            <path d="M14 14v3" />
            <path d="M20 14v.01" />
            <path d="M14 20h3" />
            <path d="M17 17h3" />
            <path d="M20 17v3" />
        </svg>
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

function deleteErrorMessage(err: unknown, labels: ReleaseHistoryLabels) {
    if (err instanceof FileApiError) {
        if (err.code === 401) return labels.deleteNeedLogin
        return err.message || labels.deleteFailed
    }
    return labels.deleteFailed
}

function uploadErrorMessage(err: unknown, labels: ReleaseHistoryLabels) {
    if (err instanceof FileApiError) {
        if (err.code === 401) return labels.uploadNeedLogin
        if (err.code === 413) return labels.uploadTooLarge
        if (
            err.message.includes('本地安装包') ||
            err.message.includes('请在桌面端')
        ) {
            return labels.uploadMissingFile
        }
        return err.message || labels.uploadFailed
    }
    return labels.uploadFailed
}

function DownloadQrHover({
    url,
    qrLabel,
    copyLabel,
    onCopied,
}: {
    url: string
    qrLabel: string
    copyLabel: string
    onCopied: () => void
}) {
    const triggerRef = useRef<HTMLButtonElement>(null)
    const hideTimerRef = useRef<number | null>(null)
    const [open, setOpen] = useState(false)
    const [pos, setPos] = useState({ top: 0, left: 0, above: false })

    function clearHideTimer() {
        if (hideTimerRef.current == null) return
        window.clearTimeout(hideTimerRef.current)
        hideTimerRef.current = null
    }

    function place() {
        const rect = triggerRef.current?.getBoundingClientRect()
        if (!rect) return
        const popoverHeight = 220
        const halfWidth = 94
        const above = rect.bottom + 12 + popoverHeight > window.innerHeight
        const rawLeft = rect.left + rect.width / 2
        setPos({
            top: above ? rect.top - 8 : rect.bottom + 8,
            left: Math.max(
                halfWidth + 8,
                Math.min(window.innerWidth - halfWidth - 8, rawLeft),
            ),
            above,
        })
    }

    function show() {
        clearHideTimer()
        place()
        setOpen(true)
    }

    function hideSoon() {
        clearHideTimer()
        hideTimerRef.current = window.setTimeout(() => setOpen(false), 140)
    }

    useEffect(() => {
        return () => clearHideTimer()
    }, [])

    async function handleCopy() {
        try {
            await copyText(url)
            onCopied()
        } catch {
            // Clipboard permission denied — keep the popover open.
        }
    }

    return (
        <>
            <button
                ref={triggerRef}
                type="button"
                className="inline-flex cursor-pointer text-zinc-600 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                aria-label={qrLabel}
                title={qrLabel}
                onMouseEnter={show}
                onMouseLeave={hideSoon}
                onFocus={show}
                onBlur={hideSoon}
            >
                <IconQrCode />
            </button>
            {open && typeof document !== 'undefined'
                ? createPortal(
                      <div
                          className="fixed z-80 flex w-[188px] flex-col items-center gap-2 rounded-xl border border-zinc-200 bg-white p-3 shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
                          style={{
                              top: pos.top,
                              left: pos.left,
                              transform: pos.above
                                  ? 'translate(-50%, -100%)'
                                  : 'translateX(-50%)',
                          }}
                          onMouseEnter={show}
                          onMouseLeave={hideSoon}
                      >
                          <DownloadQrCode
                              url={url}
                              label={qrLabel}
                              size={160}
                          />
                          <button
                              type="button"
                              className="w-full rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-500"
                              onClick={() => void handleCopy()}
                          >
                              {copyLabel}
                          </button>
                      </div>,
                      document.body,
                  )
                : null}
        </>
    )
}

function DownloadLinkCell({
    url,
    uploading,
    uploadLabel,
    uploadingLabel,
    qrLabel,
    copyLabel,
    onUpload,
    onCopied,
}: {
    url: string
    uploading: boolean
    uploadLabel: string
    uploadingLabel: string
    qrLabel: string
    copyLabel: string
    onUpload: () => void
    onCopied: () => void
}) {
    if (!url.trim()) {
        return (
            <button
                type="button"
                className="text-sm text-blue-600 hover:text-blue-500 disabled:cursor-not-allowed disabled:opacity-60 dark:text-blue-400 dark:hover:text-blue-300"
                disabled={uploading}
                onClick={onUpload}
            >
                {uploading ? uploadingLabel : uploadLabel}
            </button>
        )
    }
    return (
        <DownloadQrHover
            url={url}
            qrLabel={qrLabel}
            copyLabel={copyLabel}
            onCopied={onCopied}
        />
    )
}

export type ReleaseHistoryLabels = {
    title: string
    colAppName: string
    colVersion: string
    colDownloadLink: string
    colAppType: string
    colAppSize: string
    colPublishedAt: string
    colActions: string
    download: string
    showInFolder: string
    delete: string
    deleteConfirm: string
    cancel: string
    confirm: string
    empty: string
    downloadLinkAria: string
    upload: string
    uploading: string
    copyLink: string
    copied: string
    uploadNeedLogin: string
    uploadMissingFile: string
    uploadTooLarge: string
    uploadFailed: string
    deleteNeedLogin: string
    deleteFailed: string
    appTypes: AppReleaseTypeLabels
}

type ReleaseHistorySectionProps = {
    projectId: string
    locale: HomeLocale
    labels: ReleaseHistoryLabels
}

function formatPublishedAt(timestamp: number, locale: HomeLocale) {
    if (!timestamp) return '—'
    return new Date(timestamp).toLocaleString(locale, {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
    })
}

function formatReleaseVersion(release: AppRelease) {
    const version = release.version?.trim()
    if (version) return version
    return release.name.match(/\d+\.\d+\.\d+/)?.[0] ?? '—'
}

function appTypeLabel(type: string, labels: AppReleaseTypeLabels) {
    return labels[type] ?? type
}

function ReleaseActions({
    release,
    labels,
    onDelete,
}: {
    release: AppRelease
    labels: ReleaseHistoryLabels
    onDelete: (release: AppRelease) => void
}) {
    const [revealing, setRevealing] = useState(false)
    const localPath = release.localPath?.trim() ?? ''
    const canReveal = Boolean(localPath)
    const canDownload = Boolean(release.downloadUrl)

    async function handleReveal() {
        if (!localPath || revealing) return
        setRevealing(true)
        try {
            await revealPath(localPath)
        } finally {
            setRevealing(false)
        }
    }

    return (
        <div className="flex flex-wrap items-center gap-1.5">
            {canReveal ? (
                <button
                    type="button"
                    className={iconBtnClass}
                    disabled={revealing}
                    aria-label={labels.showInFolder}
                    title={labels.showInFolder}
                    onClick={() => void handleReveal()}
                >
                    <IconFolder />
                </button>
            ) : canDownload ? (
                <a
                    href={release.downloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    download
                    className={iconBtnClass}
                    aria-label={labels.download}
                    title={labels.download}
                >
                    <IconDownload />
                </a>
            ) : (
                <button
                    type="button"
                    className={iconBtnClass}
                    disabled
                    aria-label={labels.download}
                    title={labels.download}
                >
                    <IconDownload />
                </button>
            )}
            <button
                type="button"
                className={iconBtnDangerClass}
                aria-label={labels.delete}
                title={labels.delete}
                onClick={() => onDelete(release)}
            >
                <IconTrash />
            </button>
        </div>
    )
}

export function ReleaseHistorySection({
    projectId,
    locale,
    labels,
}: ReleaseHistorySectionProps) {
    const recordsByProjectId = usePackHistoryStore(
        (state) => state.recordsByProjectId,
    )
    const releases = recordsByProjectId[projectId] ?? EMPTY_RELEASES
    const [pendingDelete, setPendingDelete] = useState<AppRelease | null>(null)
    const [uploadingId, setUploadingId] = useState<string | null>(null)
    const [deleting, setDeleting] = useState(false)
    const [toast, setToast] = useState('')

    async function confirmDelete() {
        if (!pendingDelete || deleting) return
        const release = pendingDelete
        setDeleting(true)
        try {
            const remaining = (
                usePackHistoryStore.getState().recordsByProjectId[projectId] ?? []
            ).filter((item) => item.id !== release.id)
            const url = release.downloadUrl.trim()
            const unusedCloudUrl =
                isCloudFileUrl(url) &&
                remaining.every((item) => item.downloadUrl.trim() !== url)
            const host = await getHostInfo()
            if (unusedCloudUrl) {
                await deletePackedReleaseCloudFile(url)
            }
            usePackHistoryStore.getState().deleteRecord(projectId, release.id)
            const key = downloadUrlKeyForAppType(release.appType, host)
            if (key && url) {
                const current =
                    useProjectStore.getState().getProjectById(projectId)
                        ?.downloadUrl ?? createDefaultDownloadUrlConfig()
                if (current[key].trim() === url) {
                    const fallback =
                        remaining
                            .filter(
                                (item) =>
                                    downloadUrlKeyForAppType(item.appType, host) ===
                                        key && item.downloadUrl.trim(),
                            )
                            .sort((a, b) => b.publishedAt - a.publishedAt)[0]
                            ?.downloadUrl.trim() ?? ''
                    if (fallback !== current[key].trim()) {
                        await updateProject(
                            {
                                id: projectId,
                                downloadUrl: { ...current, [key]: fallback },
                            },
                            { silent: true },
                        )
                    }
                }
            }
            setPendingDelete(null)
        } catch (err) {
            setToast(deleteErrorMessage(err, labels))
        } finally {
            setDeleting(false)
        }
    }

    async function handleUpload(release: AppRelease) {
        if (uploadingId) return
        setUploadingId(release.id)
        try {
            const url = await uploadPackedRelease(projectId, release)
            usePackHistoryStore
                .getState()
                .setDownloadUrl(projectId, release.id, url)
            const host = await getHostInfo()
            const key = downloadUrlKeyForAppType(release.appType, host)
            if (key) {
                const current =
                    useProjectStore.getState().getProjectById(projectId)
                        ?.downloadUrl ?? createDefaultDownloadUrlConfig()
                await updateProject(
                    {
                        id: projectId,
                        downloadUrl: { ...current, [key]: url },
                    },
                    { silent: true },
                )
            }
        } catch (err) {
            setToast(uploadErrorMessage(err, labels))
        } finally {
            setUploadingId(null)
        }
    }

    return (
        <div className="flex w-full flex-col">
            <ToastMessage
                open={Boolean(toast)}
                message={toast}
                onClose={() => setToast('')}
            />
            <div>
                {releases.length === 0 ? (
                    <p className="py-16 text-center text-sm text-zinc-500 dark:text-zinc-400">
                        {labels.empty}
                    </p>
                ) : (
                    <>
                        <div className="hidden overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 md:block">
                            <table className="w-full min-w-[980px] text-left text-sm">
                                <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
                                    <tr>
                                        <th className="px-4 py-3 font-medium">
                                            {labels.colAppName}
                                        </th>
                                        <th className="px-4 py-3 text-center font-medium">
                                            {labels.colVersion}
                                        </th>
                                        <th className="px-4 py-3 text-center font-medium">
                                            {labels.colDownloadLink}
                                        </th>
                                        <th className="px-4 py-3 font-medium">
                                            {labels.colAppType}
                                        </th>
                                        <th className="px-4 py-3 font-medium">
                                            {labels.colAppSize}
                                        </th>
                                        <th className="px-4 py-3 font-medium">
                                            {labels.colPublishedAt}
                                        </th>
                                        <th className="px-4 py-3 font-medium">
                                            {labels.colActions}
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                                    {releases.map((release) => (
                                        <tr
                                            key={release.id}
                                            className="bg-white dark:bg-zinc-950"
                                        >
                                            <td className="px-4 py-3 font-medium text-zinc-900 dark:text-zinc-100">
                                                {release.name || '—'}
                                            </td>
                                            <td className="px-4 py-3 text-center font-mono text-zinc-600 dark:text-zinc-400">
                                                {formatReleaseVersion(release)}
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                <DownloadLinkCell
                                                    url={release.downloadUrl}
                                                    uploading={
                                                        uploadingId ===
                                                        release.id
                                                    }
                                                    uploadLabel={labels.upload}
                                                    uploadingLabel={
                                                        labels.uploading
                                                    }
                                                    qrLabel={
                                                        labels.downloadLinkAria
                                                    }
                                                    copyLabel={labels.copyLink}
                                                    onUpload={() =>
                                                        void handleUpload(
                                                            release,
                                                        )
                                                    }
                                                    onCopied={() =>
                                                        setToast(labels.copied)
                                                    }
                                                />
                                            </td>
                                            <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                                                {appTypeLabel(
                                                    release.appType,
                                                    labels.appTypes,
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                                                {formatBytes(release.sizeBytes)}
                                            </td>
                                            <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                                                {formatPublishedAt(
                                                    release.publishedAt,
                                                    locale,
                                                )}
                                            </td>
                                            <td className="px-4 py-3">
                                                <ReleaseActions
                                                    release={release}
                                                    labels={labels}
                                                    onDelete={setPendingDelete}
                                                />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <ul className="flex flex-col gap-3 md:hidden">
                            {releases.map((release) => (
                                <li
                                    key={release.id}
                                    className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950"
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="font-medium text-zinc-900 dark:text-zinc-100">
                                                {release.name || '—'}
                                            </p>
                                            <p className="mt-1 font-mono text-sm text-zinc-600 dark:text-zinc-400">
                                                {formatReleaseVersion(release)}
                                            </p>
                                            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                                                {appTypeLabel(
                                                    release.appType,
                                                    labels.appTypes,
                                                )}
                                                {' · '}
                                                {formatBytes(release.sizeBytes)}
                                            </p>
                                            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                                                {formatPublishedAt(
                                                    release.publishedAt,
                                                    locale,
                                                )}
                                            </p>
                                        </div>
                                        <DownloadLinkCell
                                            url={release.downloadUrl}
                                            uploading={
                                                uploadingId === release.id
                                            }
                                            uploadLabel={labels.upload}
                                            uploadingLabel={labels.uploading}
                                            qrLabel={labels.downloadLinkAria}
                                            copyLabel={labels.copyLink}
                                            onUpload={() =>
                                                void handleUpload(release)
                                            }
                                            onCopied={() =>
                                                setToast(labels.copied)
                                            }
                                        />
                                    </div>
                                    <div className="mt-3">
                                        <ReleaseActions
                                            release={release}
                                            labels={labels}
                                            onDelete={setPendingDelete}
                                        />
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </>
                )}
            </div>

            <MessageDialog
                open={Boolean(pendingDelete)}
                message={labels.deleteConfirm}
                cancelLabel={labels.cancel}
                confirmLabel={labels.confirm}
                confirmDanger
                loading={deleting}
                onClose={() => {
                    if (!deleting) setPendingDelete(null)
                }}
                onConfirm={() => void confirmDelete()}
            />
        </div>
    )
}
