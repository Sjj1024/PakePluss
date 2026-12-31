'use client'

import { useEffect, useState } from 'react'
import type { AuthUser } from '@/lib/auth-types'
import {
    AUTH_SESSION_CHANGE_EVENT,
    getAuthToken,
    getAuthUser,
} from '@/lib/auth-token'
import { syncProjectsWithCloud } from '@/lib/project-api'

type AuthSession = {
    user: AuthUser | null
    ready: boolean
}

let lastProjectSyncToken: string | null = null

async function syncProjectsIfNeeded(token: string | null) {
    if (!token) {
        lastProjectSyncToken = null
        return
    }
    if (lastProjectSyncToken === token) return
    lastProjectSyncToken = token
    try {
        await syncProjectsWithCloud({ silent: true })
    } catch {
        // Allow retry on next session event / remount.
        lastProjectSyncToken = null
    }
}

/**
 * Current signed-in user from local session cache.
 * User profile is written on login / register / OAuth (and nickname PATCH);
 * this hook does **not** call GET /me on every visit.
 * Initial state is null so SSR matches the first client render.
 */
export function useAuthUser(): AuthSession {
    const [user, setUser] = useState<AuthUser | null>(null)
    const [ready, setReady] = useState(false)

    useEffect(() => {
        function hydrateFromCache() {
            const token = getAuthToken()
            const cached = getAuthUser()
            setUser(token && cached ? cached : null)
            setReady(true)
            void syncProjectsIfNeeded(token)
        }

        function syncFromStorage() {
            const token = getAuthToken()
            const cached = getAuthUser()
            setUser(token && cached ? cached : null)
            void syncProjectsIfNeeded(token)
        }

        hydrateFromCache()
        window.addEventListener(AUTH_SESSION_CHANGE_EVENT, syncFromStorage)
        window.addEventListener('storage', syncFromStorage)
        return () => {
            window.removeEventListener(
                AUTH_SESSION_CHANGE_EVENT,
                syncFromStorage,
            )
            window.removeEventListener('storage', syncFromStorage)
        }
    }, [])

    return { user, ready }
}
