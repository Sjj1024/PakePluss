'use client'

import { useEffect, useState } from 'react'
import { resolveIconDisplaySrc, toIconSrc } from '@/lib/file-api'

/**
 * Resolve project icon for `<img src>`, including auth-protected `/files/...` URLs.
 */
export function useIconSrc(icon: string, appId?: string): string {
    const initial = toIconSrc(icon)
    const [src, setSrc] = useState(initial)

    useEffect(() => {
        let cancelled = false
        setSrc(toIconSrc(icon))
        void resolveIconDisplaySrc(icon, appId)
            .then((resolved) => {
                if (!cancelled) setSrc(resolved)
            })
            .catch(() => {
                if (!cancelled) setSrc(toIconSrc(icon))
            })
        return () => {
            cancelled = true
        }
    }, [icon, appId])

    return src
}
