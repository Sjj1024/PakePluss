import { isTauri } from '@tauri-apps/api/core'

/** Native folder picker. Returns null if cancelled or not running in Tauri. */
export async function pickLocalDirectory(
    title?: string,
): Promise<string | null> {
    if (!isTauri()) return null
    const { open } = await import('@tauri-apps/plugin-dialog')
    const selected = await open({
        directory: true,
        multiple: false,
        title,
    })
    if (Array.isArray(selected)) {
        const first = selected[0]
        return typeof first === 'string' && first.trim() ? first : null
    }
    return typeof selected === 'string' && selected.trim() ? selected : null
}
