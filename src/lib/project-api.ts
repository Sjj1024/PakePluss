import {
    createDefaultAppConfig,
    type AppConfig,
} from '@/lib/app-config'
import { getApiBaseUrl } from '@/lib/auth-api'
import { getAuthToken } from '@/lib/auth-token'
import {
    deleteUserFile,
    ensureCloudIconUrl,
    filenameFromApiFilesUrl,
    isCloudFileUrl,
} from '@/lib/file-api'
import type {
    ApiProject,
    AppsSyncResult,
    CreateProjectParams,
    CreateProjectResponse,
    DeleteProjectResponse,
    ListProjectsParams,
    ListProjectsResponse,
    ProjectStatus,
    UpdateProjectParams,
    UpdateProjectResponse,
} from '@/lib/project-types'
import { useLoadingStore, type GlobalLoadingKind } from '@/stores/loading-store'
import {
    normalizeProject,
    useProjectStore,
    type Project,
} from '@/stores/project-store'

export class ProjectApiError extends Error {
    code?: number
    data?: unknown

    constructor(message: string, code?: number, data?: unknown) {
        super(message)
        this.name = 'ProjectApiError'
        this.code = code
        this.data = data
    }
}

type InvokeOptions = {
    silent?: boolean
    /** Overlay copy when not silent. Defaults to `loading`. */
    loadingKind?: GlobalLoadingKind
}

type Envelope<T> = {
    data?: T
    error?: string
    message?: string
    code?: number
}

async function withLoading<T>(
    fn: () => Promise<T>,
    options?: InvokeOptions,
): Promise<T> {
    const silent = options?.silent === true
    const kind = options?.loadingKind ?? 'loading'
    if (!silent) useLoadingStore.getState().start(kind)
    try {
        return await fn()
    } finally {
        if (!silent) useLoadingStore.getState().stop()
    }
}

function isProjectStatus(value: unknown): value is ProjectStatus {
    return value === 'normal' || value === 'publishing' || value === 'banned'
}

/** Map cloud App → local Project; keep existing local string id when provided. */
export function cloudAppToProject(
    app: Record<string, unknown>,
    keepLocalId?: string,
): Project {
    const serverId =
        typeof app.serverId === 'number' ? app.serverId : undefined
    const status = isProjectStatus(app.status) ? app.status : undefined
    const { serverId: _s, status: _st, syncDirty: _d, ...rest } = app
    const normalized = normalizeProject({
        ...(rest as Partial<AppConfig>),
        serverId,
        status,
    })
    if (keepLocalId) {
        normalized.id = keepLocalId
    } else if (!normalized.id) {
        normalized.id = String(serverId ?? Date.now())
    }
    return normalized
}

function toSyncPayload(project: Project): Record<string, unknown> {
    const { syncDirty: _dirty, ...rest } = project
    return { ...rest }
}

/**
 * Upload local icon via `POST /files` as `{userId}_{6 random}.webp` and persist the
 * download URL on the project before cloud create/update/sync.
 * On failure, keeps the local icon and marks `syncDirty` (does not throw).
 */
async function withCloudIcon(
    project: Project,
    previousCloudIcon?: string,
): Promise<Project> {
    if (!getAuthToken() || !project.id) {
        return project
    }
    if (!project.icon && !project.launch.splashImage.trim()) {
        return project
    }
    try {
        const icon = await ensureCloudIconUrl(
            project.icon,
            project.id,
            previousCloudIcon,
        )
        const splashSrc = project.launch.splashImage.trim()
        const splashImage = splashSrc
            ? await ensureCloudIconUrl(
                  splashSrc,
                  project.id ? `${project.id}_splash` : undefined,
              )
            : splashSrc
        if (icon === project.icon && splashImage === splashSrc) return project
        const next = {
            ...project,
            icon,
            launch: { ...project.launch, splashImage },
            syncDirty: undefined,
        }
        useProjectStore.getState().upsertProject(next)
        return next
    } catch {
        const dirty = { ...project, syncDirty: true as const }
        useProjectStore.getState().upsertProject(dirty)
        return dirty
    }
}

/** Best-effort remove R2 icon for a deleted project (`DELETE /files/:filename`). */
async function deleteCloudIconBestEffort(project: Project): Promise<void> {
    if (!getAuthToken() || !project.icon?.trim()) return

    const filename = filenameFromApiFilesUrl(project.icon)
    if (!filename) return

    try {
        await deleteUserFile(filename)
    } catch {
        // Missing file / network — do not block app delete.
    }
}

async function appsFetch<T>(
    path: string,
    init?: RequestInit,
): Promise<T> {
    const token = getAuthToken()
    if (!token) {
        throw new ProjectApiError('Unauthorized', 401)
    }

    const url = `${getApiBaseUrl()}${path}`
    let res: Response
    try {
        res = await fetch(url, {
            ...init,
            headers: {
                'content-type': 'application/json',
                Authorization: `Bearer ${token}`,
                ...(init?.headers || {}),
            },
        })
    } catch {
        throw new ProjectApiError('无法连接应用服务，请确认后端已启动。')
    }

    const body = (await res.json().catch(() => ({}))) as Envelope<T>
    if (!res.ok) {
        throw new ProjectApiError(
            body.message || body.error || `请求失败（${res.status}）`,
            body.code ?? res.status,
            body.data,
        )
    }
    if (body.data === undefined) {
        throw new ProjectApiError('响应格式无效')
    }
    return body.data
}

/**
 * LWW merge by `name`. Keeps local string `id`.
 * Drops local apps that were previously synced (`serverId`) but missing on cloud.
 */
export function mergeProjectsLww(
    local: Project[],
    remote: Project[],
): Project[] {
    const byName = new Map<string, Project>()
    for (const item of local) {
        if (!item.name) continue
        byName.set(item.name, item)
    }

    const remoteNames = new Set<string>()
    for (const remoteItem of remote) {
        if (!remoteItem.name) continue
        remoteNames.add(remoteItem.name)
        const localItem = byName.get(remoteItem.name)
        if (!localItem) {
            byName.set(remoteItem.name, remoteItem)
            continue
        }
        if (remoteItem.updatedAt > localItem.updatedAt) {
            byName.set(remoteItem.name, {
                ...remoteItem,
                id: localItem.id,
            })
        } else {
            byName.set(remoteItem.name, {
                ...localItem,
                serverId: remoteItem.serverId ?? localItem.serverId,
                status: remoteItem.status ?? localItem.status,
            })
        }
    }

    for (const [name, item] of [...byName.entries()]) {
        if (item.serverId && !remoteNames.has(name)) {
            byName.delete(name)
        }
    }

    return [...byName.values()]
}

function applyUpsertedServerIds(upserted: Project[]) {
    const store = useProjectStore.getState()
    for (const item of upserted) {
        const local = store.projects.find((p) => p.name === item.name)
        if (!local) continue
        store.upsertProject({
            ...local,
            serverId: item.serverId ?? local.serverId,
            status: item.status ?? local.status,
            syncDirty: undefined,
        })
    }
}

/**
 * Pull cloud apps, LWW-merge into local store, then push newer/local-only via `/apps/sync`.
 * No-op when logged out.
 */
export async function syncProjectsWithCloud(
    options?: InvokeOptions,
): Promise<void> {
    return withLoading(
        async () => {
        const token = getAuthToken()
        if (!token) return

        const remoteRaw = await appsFetch<Record<string, unknown>[]>('/apps')
        const remote = remoteRaw.map((item) => cloudAppToProject(item))
        const local = useProjectStore.getState().projects.map(normalizeProject)
        const merged = mergeProjectsLww(local, remote)
        useProjectStore.getState().setProjects(merged)

        const remoteByName = new Map(remote.map((r) => [r.name, r]))
        const toPush = merged.filter((p) => {
            if (!p.name) return false
            const cloud = remoteByName.get(p.name)
            if (!cloud) return true
            return p.updatedAt > cloud.updatedAt
        })

        if (toPush.length === 0) return

        const prepared = await Promise.all(
            toPush.map((item) => withCloudIcon(item)),
        )

        const result = await appsFetch<AppsSyncResult>('/apps/sync', {
            method: 'POST',
            body: JSON.stringify({
                apps: prepared.map(toSyncPayload),
            }),
        })

        const upserted = (result.upserted ?? []).map((item) =>
            cloudAppToProject(item as unknown as Record<string, unknown>),
        )
        applyUpsertedServerIds(upserted)

        for (const skipped of result.skipped ?? []) {
            const server = cloudAppToProject(
                skipped.server as unknown as Record<string, unknown>,
            )
            const localHit = useProjectStore
                .getState()
                .projects.find((p) => p.name === skipped.name)
            if (!localHit) continue
            useProjectStore.getState().upsertProject({
                ...server,
                id: localHit.id,
            })
        }
        },
        { ...options, loadingKind: options?.loadingKind ?? 'syncing' },
    )
}

export async function listProjects(
    _params: ListProjectsParams = {},
    options?: InvokeOptions,
): Promise<ListProjectsResponse> {
    return withLoading(async () => {
        const list = useProjectStore
            .getState()
            .projects.map((p) => normalizeProject(p))
        return { list, total: list.length }
    }, options)
}

export async function getProject(
    id: number | string,
    options?: InvokeOptions,
): Promise<ApiProject> {
    return withLoading(async () => {
        const key = String(id)
        const project = useProjectStore
            .getState()
            .projects.find((p) => p.id === key)
        if (!project) throw new ProjectApiError('应用不存在', 404)
        return normalizeProject(project)
    }, options)
}

export async function createProject(
    params: CreateProjectParams,
    options?: InvokeOptions,
): Promise<CreateProjectResponse> {
    return withLoading(async () => {
        const project = normalizeProject(
            createDefaultAppConfig(params.showName, params),
        )
        useProjectStore.getState().upsertProject(project)

        const token = getAuthToken()
        if (token) {
            try {
                const ready = await withCloudIcon(project)
                const created = await appsFetch<Record<string, unknown>>(
                    '/apps',
                    {
                        method: 'POST',
                        body: JSON.stringify(toSyncPayload(ready)),
                    },
                )
                const cloud = cloudAppToProject(created, project.id)
                useProjectStore.getState().upsertProject(cloud)
            } catch {
                useProjectStore.getState().upsertProject({
                    ...project,
                    syncDirty: true,
                })
            }
        }

        return { success: true, id: project.id }
    }, { ...options, loadingKind: options?.loadingKind ?? 'creating' })
}

export async function updateProject(
    params: UpdateProjectParams,
    options?: InvokeOptions,
): Promise<UpdateProjectResponse> {
    return withLoading(async () => {
        const key = String(params.id)
        const existing = useProjectStore
            .getState()
            .projects.find((p) => p.id === key)
        if (!existing) throw new ProjectApiError('应用不存在', 404)

        const { id: _id, ...patch } = params
        const iconPatch =
            typeof patch.icon === 'string' ? patch.icon : undefined
        // Cleared finished icon — delete the previous cloud object after save.
        const iconCleared =
            iconPatch !== undefined &&
            !iconPatch.trim() &&
            Boolean(existing.icon.trim()) &&
            isCloudFileUrl(existing.icon)
        // Replaced with a new non-empty icon — upload path deletes the old file.
        const previousCloudIcon =
            iconPatch !== undefined &&
            iconPatch.trim() &&
            iconPatch !== existing.icon &&
            isCloudFileUrl(existing.icon)
                ? existing.icon
                : undefined

        useProjectStore
            .getState()
            .updateProject(key, patch as Partial<AppConfig>)

        const updated = useProjectStore.getState().getProjectById(key)
        if (!updated) throw new ProjectApiError('应用不存在', 404)

        const token = getAuthToken()
        if (!token) return { success: true }

        try {
            const ready = await withCloudIcon(updated, previousCloudIcon)
            if (ready.serverId) {
                const saved = await appsFetch<Record<string, unknown>>(
                    `/apps/${ready.serverId}`,
                    {
                        method: 'PATCH',
                        body: JSON.stringify(toSyncPayload(ready)),
                    },
                )
                const cloud = cloudAppToProject(saved, ready.id)
                useProjectStore.getState().upsertProject(cloud)
            } else {
                const result = await appsFetch<AppsSyncResult>('/apps/sync', {
                    method: 'POST',
                    body: JSON.stringify({
                        apps: [toSyncPayload(ready)],
                    }),
                })
                applyUpsertedServerIds(
                    (result.upserted ?? []).map((item) =>
                        cloudAppToProject(
                            item as unknown as Record<string, unknown>,
                        ),
                    ),
                )
            }
            if (iconCleared) {
                await deleteCloudIconBestEffort(existing)
            }
        } catch (err) {
            useProjectStore.getState().upsertProject({
                ...updated,
                syncDirty: true,
            })
            if (
                err instanceof ProjectApiError &&
                err.code === 409 &&
                err.data &&
                typeof err.data === 'object'
            ) {
                const cloud = cloudAppToProject(
                    err.data as Record<string, unknown>,
                    updated.id,
                )
                useProjectStore.getState().upsertProject(cloud)
            }
            // Keep local write; cloud retry on next login sync.
        }

        return { success: true }
    }, { ...options, loadingKind: options?.loadingKind ?? 'saving' })
}

export async function deleteProject(
    id: number | string,
    options?: InvokeOptions,
): Promise<DeleteProjectResponse> {
    return withLoading(async () => {
        const key = String(id)
        const existing = useProjectStore
            .getState()
            .projects.find((p) => p.id === key)

        const token = getAuthToken()
        if (token && existing?.serverId) {
            await appsFetch(`/apps/${existing.serverId}`, {
                method: 'DELETE',
            })
        }

        if (existing) {
            await deleteCloudIconBestEffort(existing)
        }

        // Remove locally only after remote work succeeds so detail UI
        // can keep showing the confirm dialog button loading state.
        useProjectStore.getState().deleteProject(key)
        return { success: true }
    }, { ...options, loadingKind: options?.loadingKind ?? 'deleting' })
}
