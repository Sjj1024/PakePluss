import { invoke, isTauri } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { APP_ICON_PLACEHOLDER_SRC } from '@/lib/app-icon-render'
import { splashCacheAppId } from '@/lib/app-config'
import {
    fetchUserFileBlob,
    isApiFilesUrl,
    isDataUrl,
} from '@/lib/file-api'
import type { AppProject } from '@/lib/project-types'

export type PackAndroidResult = {
    outputPath: string
    fileName: string
    packageName: string
    sizeBytes: number
}

export type PackMacosResult = {
    outputPath: string
    fileName: string
    packageName: string
    sizeBytes: number
}

export type PackIosResult = {
    outputPath: string
    fileName: string
    packageName: string
    sizeBytes: number
}

export type PackWindowsResult = {
    outputPath: string
    fileName: string
    packageName: string
    sizeBytes: number
}

export type PackWebclipResult = {
    outputPath: string
    fileName: string
    packageName: string
    sizeBytes: number
}

export type PackProgress = {
    message: string
    percent: number
}

export class PackApiError extends Error {
    constructor(message: string) {
        super(message)
        this.name = 'PackApiError'
    }
}

async function blobOrUrlToDataUrl(
    value: string,
    appId?: string,
): Promise<string> {
    if (isDataUrl(value)) return value
    const blob = isApiFilesUrl(value)
        ? await fetchUserFileBlob(value, appId)
        : await (await fetch(value)).blob()
    return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => {
            if (typeof reader.result === 'string') resolve(reader.result)
            else reject(new Error('failed to read icon'))
        }
        reader.onerror = () => reject(new Error('failed to read icon'))
        reader.readAsDataURL(blob)
    })
}

function packIconError(err: unknown): PackApiError {
    const message =
        err instanceof Error
            ? err.message
            : typeof err === 'string'
              ? err
              : 'failed to prepare icon'
    return new PackApiError(message)
}

/** Next/webpack asset URL (e.g. `/_next/static/media/logo.*.webp`) — not a filesystem path. */
function isBundledFrontendAsset(value: string): boolean {
    return (
        value === APP_ICON_PLACEHOLDER_SRC ||
        value.startsWith('/_next/')
    )
}

async function writeTempIconFromUrl(
    value: string,
    appId?: string,
): Promise<string> {
    const dataUrl = await blobOrUrlToDataUrl(value, appId)
    return invoke<string>('write_temp_icon', {
        dataUrl,
        appId: appId?.trim() || null,
    })
}

/**
 * Turn a UI icon (data URL / blob URL / file path / CDN URL) into a filesystem path
 * that Rust packers can open.
 * Remote http(s) icons are downloaded in Rust to bypass WebView CORS.
 */
export async function resolvePackIconPath(
    icon: string,
    appId?: string,
): Promise<string | null> {
    const value = icon.trim()
    if (!value) return null

    if (value.startsWith('file://')) {
        try {
            return decodeURIComponent(value.replace(/^file:\/\//, ''))
        } catch {
            return value.replace(/^file:\/\//, '')
        }
    }

    if (!isTauri()) return null

    const cacheAppId = appId?.trim() || null

    // Bundled default / Next asset — fetch then write a temp file (do not treat as `/...` on disk).
    if (isBundledFrontendAsset(value)) {
        try {
            return await writeTempIconFromUrl(value, appId)
        } catch (err) {
            throw packIconError(err)
        }
    }

    if (/^[a-zA-Z]:[\\/]/.test(value) || value.startsWith('/')) {
        return value
    }

    // Public CDN / external URL — native HTTP, no CORS.
    if (
        !isApiFilesUrl(value) &&
        (value.startsWith('http://') || value.startsWith('https://'))
    ) {
        try {
            return await invoke<string>('download_temp_icon', {
                url: value,
                appId: cacheAppId,
            })
        } catch (err) {
            throw packIconError(err)
        }
    }

    if (
        value.startsWith('data:') ||
        value.startsWith('blob:') ||
        isApiFilesUrl(value)
    ) {
        try {
            return await writeTempIconFromUrl(value, appId)
        } catch (err) {
            throw packIconError(err)
        }
    }

    return null
}

/** Packers use the UI default logo when the project has no custom icon. */
async function resolveProjectPackIcon(
    project: AppProject,
): Promise<string | null> {
    const icon = (project.iconPath ?? '').trim() || APP_ICON_PLACEHOLDER_SRC
    return (await resolvePackIconPath(icon, project.id)) ?? null
}

/** Resolve splash to a filesystem path; empty means the packed APK skips splash. */
async function resolveProjectPackSplash(
    project: AppProject,
): Promise<string> {
    const splash = (project.splashImage ?? '').trim()
    if (!splash) return ''
    return (
        (await resolvePackIconPath(splash, splashCacheAppId(project.id))) ?? ''
    )
}

export async function packAndroid(
    project: AppProject
): Promise<PackAndroidResult> {
    if (!isTauri()) {
        throw new PackApiError(
            'APK packaging requires the Tauri desktop app (npm run tauri:dev).'
        )
    }

    try {
        const iconPath = await resolveProjectPackIcon(project)
        const splashImage = await resolveProjectPackSplash(project)
        return await invoke<PackAndroidResult>('pack_android', {
            project: { ...project, iconPath, splashImage },
        })
    } catch (err) {
        if (err instanceof PackApiError) throw err
        const message =
            err instanceof Error
                ? err.message
                : typeof err === 'string'
                  ? err
                  : 'Pack failed'
        throw new PackApiError(message)
    }
}

export async function packMacos(
    project: AppProject
): Promise<PackMacosResult> {
    if (!isTauri()) {
        throw new PackApiError(
            'macOS packaging requires the Tauri desktop app (npm run tauri:dev).'
        )
    }

    try {
        const iconPath = await resolveProjectPackIcon(project)
        return await invoke<PackMacosResult>('pack_macos', {
            project: { ...project, iconPath },
        })
    } catch (err) {
        if (err instanceof PackApiError) throw err
        const message =
            err instanceof Error
                ? err.message
                : typeof err === 'string'
                  ? err
                  : 'Pack failed'
        throw new PackApiError(message)
    }
}

export async function packIos(project: AppProject): Promise<PackIosResult> {
    if (!isTauri()) {
        throw new PackApiError(
            'IPA packaging requires the Tauri desktop app (npm run tauri:dev).'
        )
    }

    try {
        const iconPath = await resolveProjectPackIcon(project)
        return await invoke<PackIosResult>('pack_ios', {
            project: { ...project, iconPath },
        })
    } catch (err) {
        if (err instanceof PackApiError) throw err
        const message =
            err instanceof Error
                ? err.message
                : typeof err === 'string'
                  ? err
                  : 'Pack failed'
        throw new PackApiError(message)
    }
}

export async function packWindows(
    project: AppProject
): Promise<PackWindowsResult> {
    if (!isTauri()) {
        throw new PackApiError(
            'Windows packaging requires the Tauri desktop app (npm run tauri:dev).'
        )
    }

    try {
        const iconPath = await resolveProjectPackIcon(project)
        return await invoke<PackWindowsResult>('pack_windows', {
            project: { ...project, iconPath },
        })
    } catch (err) {
        if (err instanceof PackApiError) throw err
        const message =
            err instanceof Error
                ? err.message
                : typeof err === 'string'
                  ? err
                  : 'Pack failed'
        throw new PackApiError(message)
    }
}

export async function packWebclip(
    project: AppProject
): Promise<PackWebclipResult> {
    if (!isTauri()) {
        throw new PackApiError(
            'WebClip packaging requires the Tauri desktop app (npm run tauri:dev).'
        )
    }

    try {
        const iconPath = await resolveProjectPackIcon(project)
        return await invoke<PackWebclipResult>('pack_webclip', {
            project: { ...project, iconPath },
        })
    } catch (err) {
        if (err instanceof PackApiError) throw err
        const message =
            err instanceof Error
                ? err.message
                : typeof err === 'string'
                  ? err
                  : 'Pack failed'
        throw new PackApiError(message)
    }
}

export async function listenPackProgress(
    onProgress: (p: PackProgress) => void
): Promise<UnlistenFn> {
    if (!isTauri()) {
        return () => {}
    }
    return listen<PackProgress>('pack-progress', (event) => {
        onProgress(event.payload)
    })
}

export async function revealPath(path: string): Promise<void> {
    if (!isTauri() || !path) return
    const { revealItemInDir } = await import('@tauri-apps/plugin-opener')
    await revealItemInDir(path)
}

export async function templateEnsure(): Promise<{
    apkReady: boolean
    macosReady?: boolean
    iosReady?: boolean
    windowsReady?: boolean
    webclipReady?: boolean
    keystoreReady: boolean
    templatesDir: string
}> {
    if (!isTauri()) {
        return { apkReady: false, keystoreReady: false, templatesDir: '' }
    }
    return invoke('template_ensure')
}
