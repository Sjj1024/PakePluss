import type { AppConfig } from '@/lib/app-config'

export type ProjectStatus = 'normal' | 'publishing' | 'banned'

/** Local / API project document — AppConfig plus optional cloud fields. */
export type ApiProject = AppConfig & {
    serverId?: number
    status?: ProjectStatus
    syncDirty?: boolean
}

export type ListProjectsParams = {
    page?: number
    limit?: number
    user_id?: number
    status?: ProjectStatus
}

export type ListProjectsResponse = {
    list: ApiProject[]
    total: number
}

export type CreateProjectParams = Partial<AppConfig> & {
    showName: string
}

export type CreateProjectResponse = {
    success: true
    id: string
}

export type UpdateProjectParams = Partial<AppConfig> & {
    id: string
}

export type UpdateProjectResponse = {
    success: true
}

export type DeleteProjectResponse = {
    success: true
}

export type ProjectErrorBody = {
    success?: false
    message?: string
}

export type AppsSyncSkipped = {
    name: string
    reason: 'stale'
    server: ApiProject
}

export type AppsSyncResult = {
    upserted: ApiProject[]
    skipped: AppsSyncSkipped[]
    errors: Array<{ name: string; message: string }>
}

/** Legacy packager Tauri project shape (kept for pack-api; not used by UI). */
export type ProjectSummary = {
    id: string
    name: string
    url: string
    description?: string
    iconPath?: string | null
    updatedAt: number
}

export type AppProject = {
    id: string
    name: string
    url: string
    packageId: string
    version: string
    description: string
    iconPath: string | null
    roundIcon: boolean
    network: boolean
    download: boolean
    debug: boolean
    windowPersist: boolean
    singleton: boolean
    windowMode: string
    windowWidth: number
    windowHeight: number
    safeArea: string
    orientation: string
    webClipFullScreen: boolean
    webClipRemovable: boolean
    webClipOrganization: string
    webClipDescription: string
    webClipExpirationDate: string
    webClipDurationUntilRemoval: number
    webClipConsentText: string
    webClipPayloadScope: string
    webClipRemovalDate: string
    injectJs: string
    /** 「开发调试」— pack/preview injects vConsole when true. */
    devtools: boolean
    /** 「禁止右键」— pack/preview injects context-menu block when true. */
    disableContextMenu: boolean
    sourceType: string
    htmlDir: string
    htmlEntry: string
    /** Local path / data URL / CDN URL; empty means skip splash. */
    splashImage: string
    splashDurationMs: number
    splashClickUrl: string
    createdAt: number
    updatedAt: number
}
