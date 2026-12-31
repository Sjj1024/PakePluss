/**
 * Upload a locally packed artifact via `POST /files` and map the release
 * onto the matching `AppConfig.downloadUrl` key.
 */
import { convertFileSrc, invoke, isTauri } from '@tauri-apps/api/core'
import type { DownloadUrlConfig } from '@/lib/app-config'
import { getAuthToken } from '@/lib/auth-token'
import {
    deleteUserFile,
    FileApiError,
    filenameFromApiFilesUrl,
    isCloudFileUrl,
    isFilesystemIconPath,
    uploadFile,
} from '@/lib/file-api'
import type { AppRelease } from '@/lib/release-types'

/** Same cap as Worker `POST /files` (100MB). */
export const MAX_PACK_UPLOAD_BYTES = 100 * 1024 * 1024

export type HostInfo = {
    os: string
    arch: string
}

function isArmArch(arch: string): boolean {
    return /aarch64|arm64|\barm\b/i.test(arch)
}

function guessHostInfo(): HostInfo {
    const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent
    const platform = typeof navigator === 'undefined' ? '' : navigator.platform
    const os =
        /Mac/i.test(ua) || /Mac/i.test(platform)
            ? 'macos'
            : /Win/i.test(ua) || /Win/i.test(platform)
              ? 'windows'
              : /Linux/i.test(ua) || /Linux/i.test(platform)
                ? 'linux'
                : 'unknown'
    return {
        os,
        arch: isArmArch(ua) ? 'aarch64' : 'x86_64',
    }
}

/** Current packager host; Tauri reports rustc `OS` / `ARCH`. */
export async function getHostInfo(): Promise<HostInfo> {
    if (isTauri()) {
        try {
            return await invoke<HostInfo>('host_info')
        } catch {
            // Older desktop builds without the command still pack locally.
        }
    }
    return guessHostInfo()
}

/**
 * Map a release history `appType` onto shared `downloadUrl` keys.
 * Local Windows/Linux packs use x64 unless the packager itself is running on ARM.
 */
export function downloadUrlKeyForAppType(
    appType: string,
    host: HostInfo,
): keyof DownloadUrlConfig | null {
    switch (appType) {
        case 'android':
            return 'android'
        case 'ios':
            return 'ios-ipa'
        case 'iosclip':
            return 'ios-webclip'
        case 'windows':
            return host.os === 'windows' && isArmArch(host.arch)
                ? 'windows-arm'
                : 'windows-x64'
        case 'macos':
            return isArmArch(host.arch) ? 'macos-arm' : 'macos-x64'
        case 'linux':
            return isArmArch(host.arch) ? 'linux-arm' : 'linux-x64'
        default:
            return null
    }
}

function packedContentType(fileName: string): string {
    const lower = fileName.toLowerCase()
    if (lower.endsWith('.apk')) {
        return 'application/vnd.android.package-archive'
    }
    if (lower.endsWith('.zip')) return 'application/zip'
    if (lower.endsWith('.mobileconfig')) {
        return 'application/x-apple-aspen-config'
    }
    return 'application/octet-stream'
}

function filesystemPath(path: string): string {
    const value = path.trim()
    if (value.startsWith('file://')) {
        return decodeURIComponent(value.replace(/^file:\/\//, ''))
    }
    return value
}

function basename(fileName: string): string {
    return (
        fileName
            .replace(/\\/g, '/')
            .split('/')
            .filter(Boolean)
            .pop()
            ?.trim() || 'package.bin'
    )
}

/** Unique R2 object name so two projects with the same export filename do not overwrite. */
export function packedUploadFilename(
    projectId: string,
    fileName: string,
): string {
    const safeProject =
        projectId
            .replace(/[\\/]/g, '')
            .replace(/[\u0000-\u001f\u007f]/g, '')
            .trim() || 'app'
    return `${safeProject}_${basename(fileName)}`
}

async function readLocalPackedBlob(localPath: string): Promise<Blob> {
    if (!isTauri()) {
        throw new FileApiError('请在桌面端上传本地安装包')
    }
    const path = filesystemPath(localPath)
    if (!path || !isFilesystemIconPath(path)) {
        throw new FileApiError('本地安装包不存在')
    }
    let res: Response
    try {
        res = await fetch(convertFileSrc(path))
    } catch {
        throw new FileApiError('无法读取本地安装包')
    }
    if (!res.ok) {
        throw new FileApiError('无法读取本地安装包')
    }
    return res.blob()
}

/**
 * Read the packed file and upload it. Returns the public CDN download URL.
 * Requires a logged-in session; does not fall back to a blob URL.
 */
export async function uploadPackedRelease(
    projectId: string,
    release: AppRelease,
): Promise<string> {
    if (!getAuthToken()) {
        throw new FileApiError('请先登录后再上传', 401)
    }
    const localPath = release.localPath?.trim() ?? ''
    if (!localPath) {
        throw new FileApiError('本地安装包不存在')
    }
    const blob = await readLocalPackedBlob(localPath)
    if (blob.size <= 0) {
        throw new FileApiError('本地安装包为空')
    }
    if (blob.size > MAX_PACK_UPLOAD_BYTES) {
        throw new FileApiError('文件大小不能超过 100MB', 413)
    }
    const filename = packedUploadFilename(projectId, release.name || 'package.bin')
    const file = new File([blob], filename, {
        type: packedContentType(release.name || filename),
    })
    const uploaded = await uploadFile(file, 'releases')
    const url = uploaded.url.trim()
    if (!url) {
        throw new FileApiError('上传成功但未返回下载链接')
    }
    return url
}

/**
 * Delete the cloud object for an uploaded release URL.
 * Missing files (404) are treated as already deleted.
 */
export async function deletePackedReleaseCloudFile(
    downloadUrl: string,
): Promise<void> {
    const url = downloadUrl.trim()
    if (!isCloudFileUrl(url)) return
    if (!getAuthToken()) {
        throw new FileApiError('请先登录后再删除已上传的发布', 401)
    }
    const filename = filenameFromApiFilesUrl(url)
    if (!filename) {
        throw new FileApiError('无法解析云端文件名')
    }
    try {
        await deleteUserFile(filename)
    } catch (err) {
        if (err instanceof FileApiError && err.code === 404) return
        throw err
    }
}
