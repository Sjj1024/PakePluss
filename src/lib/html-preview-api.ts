import { invoke, isTauri } from '@tauri-apps/api/core'
import { formatCompactBytes } from '@/lib/format-bytes'

export type HtmlPreviewStartResult = {
    url: string
    generation: number
}

export type HtmlDirEntry = {
    name: string
    sizeBytes: number
}

export async function htmlPreviewStart(
    root: string,
    entry?: string,
): Promise<HtmlPreviewStartResult> {
    if (!isTauri()) {
        throw new Error('html_preview_start_failed')
    }
    return invoke<HtmlPreviewStartResult>('html_preview_start', {
        root,
        entry: entry?.trim() || null,
    })
}

export async function htmlPreviewStop(generation?: number): Promise<void> {
    if (!isTauri()) return
    await invoke('html_preview_stop', {
        generation: generation ?? null,
    })
}

export async function htmlDirListEntries(root: string): Promise<HtmlDirEntry[]> {
    if (!isTauri()) return []
    const result = await invoke<{ entries: HtmlDirEntry[] }>(
        'html_dir_list_entries',
        { root },
    )
    return result.entries ?? []
}

export function pickDefaultHtmlEntry(
    names: string[],
    previous?: string,
): string {
    if (previous && names.includes(previous)) return previous
    const lower = new Map(names.map((name) => [name.toLowerCase(), name]))
    return lower.get('index.html') ?? lower.get('login.html') ?? names[0] ?? ''
}

export function htmlEntryOptionLabel(name: string, sizeBytes: number): string {
    return `${name}（${formatCompactBytes(sizeBytes)}）`
}

const HTML_PREVIEW_ERROR_CODES = [
    'html_preview_folder_missing',
    'html_preview_no_html',
    'html_preview_entry_invalid',
    'html_preview_index_missing',
    'html_preview_start_failed',
] as const

export function htmlPreviewErrorCode(err: unknown): string {
    let raw = ''
    if (typeof err === 'string') raw = err
    else if (err instanceof Error) raw = err.message
    else if (err && typeof err === 'object' && 'message' in err) {
        const message = (err as { message: unknown }).message
        if (typeof message === 'string') raw = message
    }
    for (const code of HTML_PREVIEW_ERROR_CODES) {
        if (raw.includes(code)) return code
    }
    return raw
}
