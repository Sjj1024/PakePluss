/**
 * Publish dialog helpers and cloud build-task payload builders.
 * App document shape is shared `AppConfig` (`app-config.json`); platform /
 * method are request-only fields on the build-task API, not persisted in config.
 */
import type { AppConfig } from '@/lib/app-config'
import { normalizeAppConfig } from '@/lib/app-config'
import type { PackEnabledConfig, PackEnabledKey } from '@/lib/update-manifest'

export type PublishFormValues = {
    method: string
    platforms: string[]
    debug: boolean
    description: string
}

/** Publish platform option values (used in build_type / publish). */
export const PUBLISH_PLATFORM_WIN_X64 = 'win-x64'
export const PUBLISH_PLATFORM_WIN_ARM = 'win-arm'
export const PUBLISH_PLATFORM_MAC_X64 = 'mac-x64'
export const PUBLISH_PLATFORM_MAC_ARM = 'mac-arm'
export const PUBLISH_PLATFORM_LINUX_X64 = 'linux-x64'
export const PUBLISH_PLATFORM_LINUX_ARM = 'linux-arm'

export const DEFAULT_PUBLISH_PLATFORMS = [
    PUBLISH_PLATFORM_MAC_X64,
    PUBLISH_PLATFORM_MAC_ARM,
] as const

export const DEFAULT_PUBLISH_DIALOG_PLATFORMS = [
    PUBLISH_PLATFORM_WIN_X64,
    PUBLISH_PLATFORM_MAC_ARM,
] as const

/** Mobile publish platform values. */
export const PUBLISH_PLATFORM_ANDROID = 'android'
export const PUBLISH_PLATFORM_IOS = 'ios'
export const PUBLISH_PLATFORM_IOSCLIP = 'iosclip'
/** Local pack desktop aggregate (not architecture-specific; avoid `windows` — conflicts with cloud method). */
export const PUBLISH_PLATFORM_WINDOWS = 'win'
export const PUBLISH_PLATFORM_MACOS = 'mac'

export const MOBILE_PUBLISH_PLATFORMS = new Set([
    PUBLISH_PLATFORM_ANDROID,
    PUBLISH_PLATFORM_IOS,
    PUBLISH_PLATFORM_IOSCLIP,
])

/** Local pack: single-select platforms. */
export const LOCAL_PUBLISH_PLATFORMS = [
    PUBLISH_PLATFORM_ANDROID,
    PUBLISH_PLATFORM_IOS,
    PUBLISH_PLATFORM_IOSCLIP,
    PUBLISH_PLATFORM_WINDOWS,
    PUBLISH_PLATFORM_MACOS,
] as const

export const LOCAL_PUBLISH_PLATFORM_SET = new Set<string>(LOCAL_PUBLISH_PLATFORMS)

export const DEFAULT_LOCAL_PUBLISH_DIALOG_PLATFORMS = [
    PUBLISH_PLATFORM_ANDROID,
] as const

export const DEFAULT_MOBILE_PUBLISH_DIALOG_PLATFORMS = [
    PUBLISH_PLATFORM_ANDROID,
] as const

/** Map publish platform option → remote `packEnabled` key. */
export function packEnabledKeyForPlatform(
    platform: string,
): PackEnabledKey | null {
    switch (platform) {
        case PUBLISH_PLATFORM_ANDROID:
            return 'android'
        case PUBLISH_PLATFORM_IOS:
            return 'ios'
        case PUBLISH_PLATFORM_IOSCLIP:
            return 'webclip'
        case PUBLISH_PLATFORM_WINDOWS:
        case PUBLISH_PLATFORM_WIN_X64:
        case PUBLISH_PLATFORM_WIN_ARM:
            return 'windows'
        case PUBLISH_PLATFORM_MACOS:
        case PUBLISH_PLATFORM_MAC_X64:
        case PUBLISH_PLATFORM_MAC_ARM:
            return 'macos'
        default:
            return null
    }
}

/** True when remote allows packing this publish platform (`true` only). */
export function isPublishPlatformPackEnabled(
    packEnabled: PackEnabledConfig,
    platform: string,
): boolean {
    const key = packEnabledKeyForPlatform(platform)
    if (!key) return true
    return packEnabled[key] === true
}

/** Map cloud/electron arch platforms onto local single-select values. */
export function toLocalPublishPlatform(platforms: string[]): string {
    for (const platform of platforms) {
        if (LOCAL_PUBLISH_PLATFORM_SET.has(platform)) return platform
        if (
            platform === PUBLISH_PLATFORM_WIN_X64 ||
            platform === PUBLISH_PLATFORM_WIN_ARM
        ) {
            return PUBLISH_PLATFORM_WINDOWS
        }
        if (
            platform === PUBLISH_PLATFORM_MAC_X64 ||
            platform === PUBLISH_PLATFORM_MAC_ARM
        ) {
            return PUBLISH_PLATFORM_MACOS
        }
    }
    return DEFAULT_LOCAL_PUBLISH_DIALOG_PLATFORMS[0]
}

export const PUBLISH_METHOD_CLOUD = 'windows'
export const PUBLISH_METHOD_LOCAL = 'local'
export const PUBLISH_METHOD_ELECTRON = 'electron'

const PUBLISH_METHODS = new Set([
    PUBLISH_METHOD_CLOUD,
    PUBLISH_METHOD_LOCAL,
    PUBLISH_METHOD_ELECTRON,
])

const LEGACY_PUBLISH_METHOD_MAP: Record<string, string> = {
    cloud: PUBLISH_METHOD_CLOUD,
}

const LEGACY_PUBLISH_PLATFORM_MAP: Record<string, string> = {
    '1-1': PUBLISH_PLATFORM_WIN_X64,
    '1-2': PUBLISH_PLATFORM_WIN_ARM,
    '2-1': PUBLISH_PLATFORM_MAC_X64,
    '2-2': PUBLISH_PLATFORM_MAC_ARM,
    '3-1': PUBLISH_PLATFORM_LINUX_X64,
    '3-2': PUBLISH_PLATFORM_LINUX_ARM,
}

function normalizePublishMethod(method: string): string {
    return LEGACY_PUBLISH_METHOD_MAP[method] ?? method
}

/** Normalize legacy platform ids to current publish platform values. */
export function normalizePublishPlatforms(platforms: string[]): string[] {
    return platforms.map(
        (platform) => LEGACY_PUBLISH_PLATFORM_MAP[platform] ?? platform,
    )
}

function isPublishMethod(value: string): boolean {
    return PUBLISH_METHODS.has(value)
}

/** Drop publish methods; keep deduped platform values. */
function filterPublishPlatformValues(values: string[]): string[] {
    const seen = new Set<string>()
    const result: string[] = []
    for (const value of normalizePublishPlatforms(values)) {
        const normalized = normalizePublishMethod(value)
        if (isPublishMethod(normalized) || seen.has(normalized)) continue
        seen.add(normalized)
        result.push(normalized)
    }
    return result
}

/** Platform array: method first, then selected platforms. */
export function buildPlatformArray(
    method: string,
    platforms: string[],
): string[] {
    const normalizedMethod = normalizePublishMethod(method)
    return [normalizedMethod, ...filterPublishPlatformValues(platforms)]
}

function filterMobilePlatformValues(values: string[]): string[] {
    const seen = new Set<string>()
    const result: string[] = []
    for (const value of values) {
        if (!MOBILE_PUBLISH_PLATFORMS.has(value) || seen.has(value)) continue
        seen.add(value)
        result.push(value)
    }
    return result
}

/** Mobile platform array: single selected mobile platform. */
export function buildMobilePlatformArray(platforms: string[]): string[] {
    const filtered = filterMobilePlatformValues(platforms)
    return filtered.length > 0 ? [filtered[0]] : []
}

/** Mobile publish / build_type value. */
export function buildMobilePublishValue(platforms: string[]): string {
    return buildMobilePlatformArray(platforms)[0] ?? ''
}

/** Join method + platforms for build_type, e.g. electron_mac-arm_win-x64. */
export function buildBuildType(method: string, platforms: string[]): string {
    return buildPlatformArray(method, platforms).join('_')
}

export type BuildTaskPayload = {
    pro_id: number
    name: string
    show_name: string
    app_id: string
    version: string
    description: string
    url: string
    icon: string
    publish: string
    build_type: string
    config: AppConfig
}

export function buildPublishTaskPayload(params: {
    pro_id: number
    name: string
    show_name: string
    app_id: string
    version: string
    description: string
    url: string
    icon: string
    publish: string
    platforms: string[]
    config: AppConfig
}): BuildTaskPayload {
    const { platforms, ...rest } = params
    return {
        ...rest,
        build_type: buildBuildType(params.publish, platforms),
    }
}

export function buildMobilePublishTaskPayload(params: {
    pro_id: number
    name: string
    show_name: string
    app_id: string
    version: string
    description: string
    url: string
    icon: string
    platforms: string[]
    config: AppConfig
}): BuildTaskPayload {
    const publish = buildMobilePublishValue(params.platforms)
    return {
        pro_id: params.pro_id,
        name: params.name,
        show_name: params.show_name,
        app_id: params.app_id,
        version: params.version,
        description: params.description,
        url: params.url,
        icon: params.icon,
        publish,
        build_type: publish,
        config: params.config,
    }
}

/** Apply desktop publish dialog fields onto AppConfig (debug + description). */
export function applyPublishToAppConfig(
    base: AppConfig,
    values: PublishFormValues,
): AppConfig {
    return normalizeAppConfig({
        ...base,
        debug: values.debug,
        description: values.description.trim() || base.description,
    })
}

/** Apply mobile publish dialog fields onto AppConfig (debug + description). */
export function applyMobilePublishToAppConfig(
    base: AppConfig,
    values: Pick<PublishFormValues, 'platforms' | 'debug' | 'description'>,
): AppConfig {
    return normalizeAppConfig({
        ...base,
        debug: values.debug,
        description: values.description.trim() || base.description,
    })
}
