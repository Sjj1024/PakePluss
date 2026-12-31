'use client'

import { useEffect } from 'react'
import { isTauri } from '@tauri-apps/api/core'
import { openExternal } from '@/lib/open-external'

/** Desktop shell bootstrap: external links + disable native context menu. */
export function TauriBootstrap() {
    useEffect(() => {
        if (!isTauri()) return

        document.documentElement.dataset.tauri = 'true'

        function handleClick(event: MouseEvent) {
            const target = event.target
            if (!(target instanceof Element)) return

            const anchor = target.closest('a[href]')
            if (!(anchor instanceof HTMLAnchorElement)) return
            if (anchor.target !== '_blank') return

            const href = anchor.href
            if (!href || href.startsWith('blob:') || href.startsWith('data:')) {
                return
            }

            event.preventDefault()
            void openExternal(href)
        }

        /** Block the WebView native right-click menu; custom React menus still work. */
        function handleContextMenu(event: MouseEvent) {
            event.preventDefault()
        }

        document.addEventListener('click', handleClick)
        // Keep native right-click in dev for inspect / debugging.
        const blockContextMenu = process.env.NODE_ENV !== 'development'
        if (blockContextMenu) {
            document.addEventListener('contextmenu', handleContextMenu)
        }
        return () => {
            document.removeEventListener('click', handleClick)
            if (blockContextMenu) {
                document.removeEventListener('contextmenu', handleContextMenu)
            }
        }
    }, [])

    return null
}
