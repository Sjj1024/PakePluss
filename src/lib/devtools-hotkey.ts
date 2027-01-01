/** Unlock Ctrl+Shift+I / Cmd+Option+I after About logo triple-click. */
const UNLOCK_KEY = '__PACBAO_DEVTOOLS_HOTKEY_UNLOCKED__'

type HotkeyWindow = Window & {
    [UNLOCK_KEY]?: boolean
}

export function unlockDevtoolsHotkeys(): void {
    ;(window as HotkeyWindow)[UNLOCK_KEY] = true
}

export function isDevtoolsHotkey(event: KeyboardEvent): boolean {
    if (event.code !== 'KeyI') return false
    const mac = event.metaKey && event.altKey
    const win = event.ctrlKey && event.shiftKey
    return mac || win
}

export function areDevtoolsHotkeysUnlocked(): boolean {
    return (window as HotkeyWindow)[UNLOCK_KEY] === true
}
