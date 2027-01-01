import { invoke, isTauri } from '@tauri-apps/api/core'
import { WebviewWindow } from '@tauri-apps/api/webviewWindow'
import { resolvePackIconPath } from '@/lib/pack-api'

const PREVIEW_LABEL = 'preview'

export type PreviewWindowOptions = {
    title: string
    url: string
    width: number
    height: number
    icon?: string
    /** App / project id — local icon cache overwrites `icon_{id}.*`. */
    appId?: string
    userAgent?: string
    /** Document-start script; empty skips injection. */
    injectJs?: string
    /** When true, preview injects and starts vConsole. */
    devtools?: boolean
    /** When true, preview injects a context-menu block. */
    disableContextMenu?: boolean
    /** Fired when this preview window is destroyed. */
    onClosed?: () => void
}

function isHttpUrl(value: string) {
    try {
        const parsed = new URL(value)
        return parsed.protocol === 'http:' || parsed.protocol === 'https:'
    } catch {
        return false
    }
}

/**
 * Open (or recreate) a preview WebviewWindow that loads the configured site.
 * Creation goes through Rust so `injectJs` can run at document start.
 * userAgent is only applied when non-empty; icon is applied after create.
 */
export async function openPreviewWindow(
    options: PreviewWindowOptions,
): Promise<void> {
    if (!isTauri()) return

    const url = options.url.trim()
    if (!url || !isHttpUrl(url)) {
        throw new Error('invalid preview url')
    }

    const title = options.title.trim() || 'Preview'
    const width =
        Number.isFinite(options.width) && options.width > 0
            ? Math.round(options.width)
            : 1200
    const height =
        Number.isFinite(options.height) && options.height > 0
            ? Math.round(options.height)
            : 800
    const userAgent = options.userAgent?.trim() || null
    const injectJs = options.injectJs ?? ''
    const devtools = options.devtools === true
    const disableContextMenu = options.disableContextMenu === true

    const iconPath = options.icon?.trim()
        ? await resolvePackIconPath(options.icon, options.appId).catch(
              () => null,
          )
        : null

    await invoke('open_preview_window', {
        url,
        title,
        width,
        height,
        userAgent,
        injectJs,
        devtools,
        disableContextMenu,
    })

    const preview = await WebviewWindow.getByLabel(PREVIEW_LABEL)
    if (!preview) {
        throw new Error('failed to create preview window')
    }

    if (iconPath) {
        try {
            await preview.setIcon(iconPath)
        } catch (err) {
            // Window is usable even if icon fails.
            console.warn('preview setIcon failed', err)
        }
    }

    if (options.onClosed) {
        const onClosed = options.onClosed
        void preview.once('tauri://destroyed', () => {
            onClosed()
        })
    }
}
