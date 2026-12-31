import { create } from 'zustand'

/** Global overlay copy — keep in sync with `HOME_STRINGS` keys used by GlobalLoading. */
export type GlobalLoadingKind =
    | 'loading'
    | 'saving'
    | 'packing'
    | 'creating'
    | 'deleting'
    | 'syncing'

type LoadingState = {
    pendingCount: number
    kind: GlobalLoadingKind
    start: (kind?: GlobalLoadingKind) => void
    stop: () => void
}

export const selectIsGlobalLoading = (s: LoadingState) => s.pendingCount > 0
export const selectGlobalLoadingKind = (s: LoadingState) => s.kind

export const useLoadingStore = create<LoadingState>((set, get) => ({
    pendingCount: 0,
    kind: 'loading',
    start: (kind = 'loading') =>
        set({
            pendingCount: get().pendingCount + 1,
            kind,
        }),
    stop: () => {
        const next = Math.max(0, get().pendingCount - 1)
        set({
            pendingCount: next,
            ...(next === 0 ? { kind: 'loading' as const } : {}),
        })
    },
}))
