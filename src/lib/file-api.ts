import { convertFileSrc, invoke, isTauri } from '@tauri-apps/api/core'
import { getApiBaseUrl } from '@/lib/auth-api'
import { getAuthToken, getAuthUser } from '@/lib/auth-token'
import type {
    FileErrorBody,
    FileItem,
    UploadFileResponse,
} from '@/lib/file-types'

export class FileApiError extends Error {
    code?: number

    constructor(message: string, code?: number) {
        super(message)
        this.name = 'FileApiError'
        this.code = code
    }
}

type Envelope<T> = {
    data?: T
    error?: string
    message?: string
    code?: number
}

/** Object URLs for authenticated Worker `/files/...` icons (legacy). */
const apiFileObjectUrlCache = new Map<string, string>()

export function isDataUrl(value: string): boolean {
    return value.startsWith('data:')
}

export function isFilesystemIconPath(value: string): boolean {
    const v = value.trim()
    if (!v || isDataUrl(v) || v.startsWith('blob:') || v.startsWith('http')) {
        return false
    }
    return (
        v.startsWith('file://') ||
        v.startsWith('/') ||
        /^[a-zA-Z]:[\\/]/.test(v)
    )
}

/** Public R2 / CDN base, e.g. `https://files.pacbao.com`. */
export function getFilesBaseUrl(): string {
    const fromEnv = process.env.NEXT_PUBLIC_FILES_URL?.trim()
    if (fromEnv) return fromEnv.replace(/\/$/, '')
    return 'https://files.pacbao.com'
}

/** Authenticated Worker download URL (upload/list/delete still use this API). */
function apiAuthenticatedFileUrl(filename: string): string {
    return `${getApiBaseUrl()}/files/${encodeURIComponent(filename)}`
}

/**
 * Public object URL stored in `AppConfig.icon`:
 * `{FILES_URL}/users/{userId}/{filename}`
 */
export function userFileUrl(
    filename: string,
    userId?: number | string,
): string {
    const id = userId ?? getAuthUser()?.id
    if (id === undefined || id === null || String(id).trim() === '') {
        throw new FileApiError('缺少用户 ID，无法生成文件外链', 401)
    }
    return `${getFilesBaseUrl()}/users/${id}/${encodeURIComponent(filename)}`
}

/**
 * R2 filename for an app icon: `{userId}_{6 random alnum}.webp`.
 * A new name is generated on every upload so CDN/clients never keep a stale image.
 */
export function appIconFilename(userId?: string | number): string {
    const raw = String(
        userId ?? getAuthUser()?.id ?? 'u',
    )
    const safe =
        raw
            .replace(/[\\/]/g, '')
            .replace(/[\u0000-\u001f\u007f]/g, '')
            .trim() || 'u'
    const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789'
    let rand = ''
    for (let i = 0; i < 6; i++) {
        rand += alphabet[Math.floor(Math.random() * alphabet.length)]!
    }
    return `${safe}_${rand}.webp`
}

/** Legacy: Worker `GET /files/:filename` (needs Bearer). */
export function isApiFilesUrl(url: string): boolean {
    const value = url.trim()
    if (!value) return false
    try {
        const parsed = new URL(value)
        const base = new URL(getApiBaseUrl())
        return (
            parsed.origin === base.origin &&
            parsed.pathname.startsWith('/files/') &&
            parsed.pathname.length > '/files/'.length
        )
    } catch {
        return false
    }
}

/** Public CDN: `{FILES_URL}/users/{userId}/{filename}`. */
export function isPublicFilesUrl(url: string): boolean {
    const value = url.trim()
    if (!value) return false
    try {
        const parsed = new URL(value)
        const base = new URL(getFilesBaseUrl())
        return (
            parsed.origin === base.origin &&
            /^\/users\/[^/]+\/[^/]+/.test(parsed.pathname)
        )
    } catch {
        return false
    }
}

/** True if icon is already on our cloud (public CDN or legacy API URL). */
export function isCloudFileUrl(url: string): boolean {
    return isPublicFilesUrl(url) || isApiFilesUrl(url)
}

/**
 * Extract R2 filename from a stored icon URL for `DELETE /files/:filename`.
 * Supports public `/users/{id}/{name}` and legacy `/files/{name}`.
 */
export function filenameFromApiFilesUrl(url: string): string | null {
    const value = url.trim()
    if (!value) return null
    try {
        const pathname = new URL(value).pathname
        if (isPublicFilesUrl(value)) {
            const parts = pathname.split('/').filter(Boolean)
            // users / {userId} / {filename}
            if (parts.length >= 3 && parts[0] === 'users') {
                return decodeURIComponent(parts.slice(2).join('/'))
            }
            return null
        }
        if (isApiFilesUrl(value)) {
            return decodeURIComponent(pathname.slice('/files/'.length))
        }
        return null
    } catch {
        return null
    }
}

/** Convert a stored icon value into an `<img src>` URL (sync; no auth fetch). */
export function toIconSrc(icon: string): string {
    const value = icon.trim()
    if (!value) return ''
    if (
        isDataUrl(value) ||
        value.startsWith('blob:') ||
        value.startsWith('http://') ||
        value.startsWith('https://')
    ) {
        return value
    }
    if (!isTauri()) return value
    try {
        const path = value.startsWith('file://')
            ? decodeURIComponent(value.replace(/^file:\/\//, ''))
            : value
        return convertFileSrc(path)
    } catch {
        return value
    }
}

function invokeAppId(appId?: string): string | null {
    const value = appId?.trim()
    return value ? value : null
}

/**
 * Resolve icon for `<img>` / canvas.
 * Legacy Worker `/files/...` URLs need Bearer; public CDN URLs use the URL directly.
 * On Tauri, CDN / http(s) icons are cached to disk in the background (non-blocking),
 * same idea as Android IconBitmapLoader — UI never waits on the pack cache.
 */
export async function resolveIconDisplaySrc(
    icon: string,
    appId?: string,
): Promise<string> {
    const value = icon.trim()
    if (!value) return ''
    if (isApiFilesUrl(value)) {
        const cached = apiFileObjectUrlCache.get(value)
        if (cached) return cached
        const blob = await fetchUserFileBlob(value, appId)
        const objectUrl = URL.createObjectURL(blob)
        apiFileObjectUrlCache.set(value, objectUrl)
        return objectUrl
    }
    // Implicit pack cache: fire-and-forget; display still uses CDN / convertFileSrc.
    if (
        isTauri() &&
        (isPublicFilesUrl(value) ||
            ((value.startsWith('http://') || value.startsWith('https://')) &&
                !isApiFilesUrl(value)))
    ) {
        void ensureLocalIconCache(value, appId)
    }
    return toIconSrc(value)
}

export async function dataUrlToFile(
    dataUrl: string,
    filename = 'icon.webp',
): Promise<File> {
    const res = await fetch(dataUrl)
    const blob = await res.blob()
    const type = blob.type || 'image/webp'
    return new File([blob], filename, { type })
}

async function filesFetchJson<T>(
    path: string,
    init?: RequestInit,
): Promise<T> {
    const token = getAuthToken()
    if (!token) {
        throw new FileApiError('Unauthorized', 401)
    }

    const url = `${getApiBaseUrl()}${path}`
    let res: Response
    try {
        res = await fetch(url, {
            ...init,
            headers: {
                Authorization: `Bearer ${token}`,
                ...(init?.headers || {}),
            },
        })
    } catch {
        throw new FileApiError('无法连接文件服务，请确认后端已启动。')
    }

    const body = (await res.json().catch(() => ({}))) as Envelope<T> &
        FileErrorBody
    if (!res.ok) {
        throw new FileApiError(
            body.message || body.error || `请求失败（${res.status}）`,
            body.code ?? res.status,
        )
    }
    if (body.data === undefined) {
        throw new FileApiError('响应格式无效')
    }
    return body.data
}

/** POST `/files` — multipart field `file`; same name overwrites. */
export async function uploadUserFile(file: File): Promise<FileItem> {
    const form = new FormData()
    form.append('file', file, file.name)
    return filesFetchJson<FileItem>('/files', {
        method: 'POST',
        body: form,
    })
}

/** GET `/files` — list current user files. */
export async function listUserFiles(): Promise<FileItem[]> {
    return filesFetchJson<FileItem[]>('/files')
}

/** DELETE `/files/:filename`. */
export async function deleteUserFile(filename: string): Promise<void> {
    await filesFetchJson<{ deleted: boolean; name: string }>(
        `/files/${encodeURIComponent(filename)}`,
        { method: 'DELETE' },
    )
}

/** GET `/files/:filename` — binary download with Bearer (or public CDN without). */
export async function fetchUserFileBlob(
    filenameOrUrl: string,
    appId?: string,
): Promise<Blob> {
    const trimmed = filenameOrUrl.trim()

    if (isPublicFilesUrl(trimmed)) {
        // Desktop: native HTTP bypasses WebView CORS on files.pacbao.com.
        if (isTauri()) {
            try {
                const dataUrl = await invoke<string>('download_url_as_data_url', {
                    url: trimmed,
                    appId: invokeAppId(appId),
                })
                const res = await fetch(dataUrl)
                return res.blob()
            } catch (err) {
                const message =
                    err instanceof Error
                        ? err.message
                        : typeof err === 'string'
                          ? err
                          : '无法连接文件 CDN。'
                throw new FileApiError(message)
            }
        }
        let res: Response
        try {
            res = await fetch(trimmed)
        } catch {
            throw new FileApiError('无法连接文件 CDN。')
        }
        if (!res.ok) {
            throw new FileApiError(`下载文件失败（${res.status}）`, res.status)
        }
        return res.blob()
    }

    const token = getAuthToken()
    if (!token) {
        throw new FileApiError('Unauthorized', 401)
    }

    const url = trimmed.startsWith('http')
        ? trimmed
        : apiAuthenticatedFileUrl(trimmed)

    let res: Response
    try {
        res = await fetch(url, {
            headers: { Authorization: `Bearer ${token}` },
        })
    } catch {
        throw new FileApiError('无法连接文件服务，请确认后端已启动。')
    }

    if (!res.ok) {
        throw new FileApiError(
            `下载文件失败（${res.status}）`,
            res.status,
        )
    }
    return res.blob()
}

/**
 * Turn a stored icon (data URL / path / blob) into a `File` for multipart upload.
 */
export async function iconValueToFile(
    icon: string,
    filename: string,
    appId?: string,
): Promise<File> {
    const value = icon.trim()
    if (!value) {
        throw new FileApiError('图标为空', 400)
    }
    if (isDataUrl(value)) {
        return dataUrlToFile(value, filename)
    }
    if (value.startsWith('blob:')) {
        const res = await fetch(value)
        const blob = await res.blob()
        return new File([blob], filename, {
            type: blob.type || 'image/png',
        })
    }
    if (isApiFilesUrl(value)) {
        const blob = await fetchUserFileBlob(value, appId)
        return new File([blob], filename, {
            type: blob.type || 'image/png',
        })
    }
    if (
        value.startsWith('http://') ||
        value.startsWith('https://')
    ) {
        let blob: Blob
        if (isPublicFilesUrl(value)) {
            blob = await fetchUserFileBlob(value, appId)
        } else if (isTauri()) {
            try {
                const dataUrl = await invoke<string>('download_url_as_data_url', {
                    url: value,
                    appId: invokeAppId(appId),
                })
                blob = await (await fetch(dataUrl)).blob()
            } catch (err) {
                const message =
                    err instanceof Error
                        ? err.message
                        : typeof err === 'string'
                          ? err
                          : '读取图标失败'
                throw new FileApiError(message)
            }
        } else {
            const res = await fetch(value)
            if (!res.ok) {
                throw new FileApiError(`读取图标失败（${res.status}）`, res.status)
            }
            blob = await res.blob()
        }
        return new File([blob], filename, {
            type: blob.type || 'image/png',
        })
    }

    // Filesystem path — read via Tauri / canvas-safe helper.
    const dataUrl = await resolveIconForCanvas(value, appId)
    if (!isDataUrl(dataUrl)) {
        throw new FileApiError('无法读取本地图标')
    }
    return dataUrlToFile(dataUrl, filename)
}

/**
 * Upload app icon via `POST /files` as `{userId}_{6 random}.webp`.
 * Returns the public CDN URL to store in `AppConfig.icon`.
 * Best-effort deletes [previousCloudIcon] after a successful upload.
 * On Tauri, seeds the app-id-keyed local cache so pack does not re-download.
 */
export async function uploadAppIcon(
    icon: string,
    previousCloudIcon?: string,
    appId?: string,
): Promise<string> {
    const filename = appIconFilename()
    const file = await iconValueToFile(icon, filename, appId)
    const item = await uploadUserFile(file)
    const url = userFileUrl(item.name)
    const oldName = previousCloudIcon
        ? filenameFromApiFilesUrl(previousCloudIcon)
        : null
    if (oldName && oldName !== item.name) {
        try {
            await deleteUserFile(oldName)
        } catch {
            // Missing / network — do not fail the new upload.
        }
    }
    await seedRemoteIconCache(url, icon, appId)
    return url
}

/**
 * Ensure a CDN / http(s) icon exists in the local app-id-keyed cache (download on miss).
 * Non-blocking caller should `void` this — never gate page entry on it.
 */
export async function ensureLocalIconCache(
    icon: string,
    appId?: string,
): Promise<string | null> {
    const value = icon.trim()
    if (!value || !isTauri()) return null
    if (!(value.startsWith('http://') || value.startsWith('https://'))) {
        return isFilesystemIconPath(value) ? value : null
    }
    if (isApiFilesUrl(value)) return null
    try {
        return await invoke<string>('download_temp_icon', {
            url: value,
            appId: invokeAppId(appId),
        })
    } catch {
        return null
    }
}

/**
 * Icon bytes to pack / preview: the rendered `icon` (crop, zoom, radius).
 * `iconSource` is only the editor original and must not be packed — it is often
 * a local file while `icon` is a data URL or CDN URL, and preferring the
 * filesystem path would ship the unedited image.
 */
export function pickPackIconSource(icon: string, iconSource = ''): string {
    return icon.trim() || iconSource.trim()
}

async function seedRemoteIconCache(
    cloudUrl: string,
    localIcon: string,
    appId?: string,
): Promise<void> {
    if (!isTauri() || !cloudUrl.trim()) return
    const local = localIcon.trim()
    if (!local) return
    const cacheAppId = invokeAppId(appId)
    try {
        if (isDataUrl(local)) {
            await invoke('cache_remote_icon', {
                url: cloudUrl,
                dataUrl: local,
                path: null,
                appId: cacheAppId,
            })
            return
        }
        if (isFilesystemIconPath(local)) {
            await invoke('cache_remote_icon', {
                url: cloudUrl,
                dataUrl: null,
                path: local.startsWith('file://')
                    ? decodeURIComponent(local.replace(/^file:\/\//, ''))
                    : local,
                appId: cacheAppId,
            })
            return
        }
        if (local.startsWith('blob:')) {
            const dataUrl = await new Promise<string>((resolve, reject) => {
                void fetch(local)
                    .then((res) => res.blob())
                    .then((blob) => {
                        const reader = new FileReader()
                        reader.onload = () => {
                            if (typeof reader.result === 'string') {
                                resolve(reader.result)
                            } else {
                                reject(new Error('failed to read icon'))
                            }
                        }
                        reader.onerror = () =>
                            reject(new Error('failed to read icon'))
                        reader.readAsDataURL(blob)
                    })
                    .catch(reject)
            })
            await invoke('cache_remote_icon', {
                url: cloudUrl,
                dataUrl,
                path: null,
                appId: cacheAppId,
            })
        }
    } catch {
        // Cache seed is best-effort; pack can still download on miss.
    }
}

/**
 * If logged in and `icon` is local, upload and return the public CDN URL.
 * No-op when logged out, empty, or already a cloud / external http(s) URL.
 */
export async function ensureCloudIconUrl(
    icon: string,
    projectId?: string,
    previousCloudIcon?: string,
): Promise<string> {
    const value = icon.trim()
    if (!value) return value
    if (!getAuthToken()) return value
    if (isCloudFileUrl(value)) return value
    // Other external http(s) — keep as-is.
    if (value.startsWith('http://') || value.startsWith('https://')) {
        return value
    }
    return uploadAppIcon(value, previousCloudIcon, projectId)
}

/**
 * Upload via `POST /files` when logged in; otherwise object URL stub (browser).
 * `_folder` is unused (R2 keys are per-user + filename only).
 */
export async function uploadFile(
    file: File,
    _folder: string,
): Promise<UploadFileResponse> {
    if (!getAuthToken()) {
        const url = URL.createObjectURL(file)
        return {
            success: true,
            key: file.name,
            url,
        }
    }
    const item = await uploadUserFile(file)
    return {
        success: true,
        key: item.name,
        url: userFileUrl(item.name),
    }
}

/**
 * Persist icon for project storage.
 * Data URLs are written under app data `project-icons/icon_{appId}.{ext}`
 * so localStorage only keeps a short path string and re-saves overwrite.
 */
export async function resolveIconUrl(
    icon: string,
    appId: string,
    suffix?: string,
): Promise<string> {
    if (!icon) return ''
    if (!isDataUrl(icon)) return icon
    if (!isTauri()) {
        // Browser / non-desktop: keep data URL (localStorage quota still applies).
        return icon
    }
    try {
        return await invoke<string>('save_project_icon', {
            dataUrl: icon,
            appId,
            suffix: suffix?.trim() || null,
        })
    } catch (err) {
        const message =
            err instanceof Error
                ? err.message
                : typeof err === 'string'
                  ? err
                  : 'failed to save icon'
        throw new FileApiError(message)
    }
}

/**
 * Resolve an icon into a same-origin URL safe for canvas `toDataURL`.
 * On-disk Tauri paths are read as data URLs to avoid tainted-canvas SecurityError.
 * API `/files` URLs are fetched with Bearer then converted to a data URL.
 */
export async function resolveIconForCanvas(
    icon: string,
    appId?: string,
): Promise<string> {
    const value = icon.trim()
    if (!value) return ''
    if (
        isDataUrl(value) ||
        value.startsWith('blob:')
    ) {
        return value
    }
    if (isApiFilesUrl(value)) {
        const blob = await fetchUserFileBlob(value, appId)
        return new Promise((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => {
                if (typeof reader.result === 'string') resolve(reader.result)
                else reject(new FileApiError('failed to read icon'))
            }
            reader.onerror = () =>
                reject(new FileApiError('failed to read icon'))
            reader.readAsDataURL(blob)
        })
    }
    if (
        value.startsWith('http://') ||
        value.startsWith('https://')
    ) {
        return value
    }
    if (isFilesystemIconPath(value) && isTauri()) {
        try {
            return await invoke<string>('read_project_icon', { path: value })
        } catch (err) {
            const message =
                err instanceof Error
                    ? err.message
                    : typeof err === 'string'
                      ? err
                      : 'failed to read icon'
            throw new FileApiError(message)
        }
    }
    return toIconSrc(value)
}

/**
 * Write icon + source to disk when they are data URLs.
 * Deduplicates when both values are the same string.
 * Files are `icon_{appId}.{ext}` and `icon_{appId}_source.{ext}`.
 */
export async function resolveIconPair(
    icon: string,
    iconSource: string,
    appId: string,
): Promise<{ icon: string; iconSource: string }> {
    const nextIcon = await resolveIconUrl(icon, appId)
    if (!iconSource) {
        return { icon: nextIcon, iconSource: '' }
    }
    if (iconSource === icon) {
        return { icon: nextIcon, iconSource: nextIcon }
    }
    const nextSource = await resolveIconUrl(iconSource, appId, 'source')
    return { icon: nextIcon, iconSource: nextSource }
}

export type { FileErrorBody, FileItem }
