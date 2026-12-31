'use client'

import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { createId } from '@/lib/create-id'
import type { AppRelease, AppReleaseType } from '@/lib/release-types'

const MAX_RECORDS_PER_PROJECT = 50
export const EMPTY_RELEASES: AppRelease[] = []

export type LocalPackRecordInput = {
    projectId: string
    fileName: string
    outputPath: string
    sizeBytes: number
    appType: AppReleaseType
    version: string
}

type PackHistoryState = {
    recordsByProjectId: Record<string, AppRelease[]>
    addLocalPack: (input: LocalPackRecordInput) => void
    setDownloadUrl: (projectId: string, releaseId: string, downloadUrl: string) => void
    deleteRecord: (projectId: string, releaseId: string) => void
    clearProject: (projectId: string) => void
}

function normalizeRecords(value: unknown): AppRelease[] {
    if (!Array.isArray(value)) return []
    return value.filter((item): item is AppRelease => {
        if (!item || typeof item !== 'object') return false
        const rec = item as AppRelease
        return (
            typeof rec.id === 'string' &&
            typeof rec.projectId === 'string' &&
            typeof rec.name === 'string' &&
            typeof rec.appType === 'string'
        )
    })
}

export function localPackAppType(platform: string): AppReleaseType {
    switch (platform) {
        case 'android':
            return 'android'
        case 'ios':
            return 'ios'
        case 'iosclip':
            return 'iosclip'
        case 'win':
            return 'windows'
        case 'mac':
            return 'macos'
        default:
            return platform
    }
}

export const usePackHistoryStore = create<PackHistoryState>()(
    persist(
        (set, get) => ({
            recordsByProjectId: {},
            addLocalPack: (input) => {
                const projectId = input.projectId.trim()
                if (!projectId) return
                const record: AppRelease = {
                    id: createId(),
                    projectId,
                    name: input.fileName,
                    downloadUrl: '',
                    localPath: input.outputPath,
                    appType: input.appType,
                    version: input.version.trim(),
                    sizeBytes:
                        typeof input.sizeBytes === 'number' && input.sizeBytes >= 0
                            ? input.sizeBytes
                            : 0,
                    publishedAt: Date.now(),
                }
                const existing =
                    get().recordsByProjectId[projectId] ?? EMPTY_RELEASES
                set({
                    recordsByProjectId: {
                        ...get().recordsByProjectId,
                        [projectId]: [record, ...existing].slice(
                            0,
                            MAX_RECORDS_PER_PROJECT,
                        ),
                    },
                })
            },
            setDownloadUrl: (projectId, releaseId, downloadUrl) => {
                const existing = get().recordsByProjectId[projectId]
                if (!existing) return
                const url = downloadUrl.trim()
                set({
                    recordsByProjectId: {
                        ...get().recordsByProjectId,
                        [projectId]: existing.map((item) =>
                            item.id === releaseId
                                ? { ...item, downloadUrl: url }
                                : item,
                        ),
                    },
                })
            },
            deleteRecord: (projectId, releaseId) => {
                const existing = get().recordsByProjectId[projectId]
                if (!existing) return
                set({
                    recordsByProjectId: {
                        ...get().recordsByProjectId,
                        [projectId]: existing.filter((item) => item.id !== releaseId),
                    },
                })
            },
            clearProject: (projectId) => {
                const next = { ...get().recordsByProjectId }
                delete next[projectId]
                set({ recordsByProjectId: next })
            },
        }),
        {
            name: 'pacbao-pack-history',
            storage: createJSONStorage(() => localStorage),
            version: 1,
            partialize: (state) => ({
                recordsByProjectId: state.recordsByProjectId,
            }),
            merge: (persisted, current) => {
                const raw = (persisted ?? {}) as {
                    recordsByProjectId?: Record<string, unknown>
                }
                const recordsByProjectId: Record<string, AppRelease[]> = {}
                if (raw.recordsByProjectId && typeof raw.recordsByProjectId === 'object') {
                    for (const [id, list] of Object.entries(raw.recordsByProjectId)) {
                        recordsByProjectId[id] = normalizeRecords(list)
                    }
                }
                return { ...current, recordsByProjectId }
            },
        },
    ),
)
