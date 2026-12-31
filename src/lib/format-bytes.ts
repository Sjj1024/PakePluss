export function formatBytes(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
    const units = ['B', 'KB', 'MB', 'GB', 'TB']
    const index = Math.min(
        Math.floor(Math.log(bytes) / Math.log(1024)),
        units.length - 1,
    )
    const value = bytes / 1024 ** index
    const digits = index === 0 ? 0 : value >= 100 ? 0 : value >= 10 ? 1 : 2
    return `${value.toFixed(digits)} ${units[index]}`
}

/** Compact size for dropdown labels, e.g. `2.4M`, `211K`. */
export function formatCompactBytes(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes < 0) return '0B'
    if (bytes < 1024) return `${Math.round(bytes)}B`
    const units = ['K', 'M', 'G', 'T'] as const
    let value = bytes / 1024
    let unit = 0
    while (value >= 1024 && unit < units.length - 1) {
        value /= 1024
        unit += 1
    }
    const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2
    const text = value
        .toFixed(digits)
        .replace(/(\.\d*?)0+$/, '$1')
        .replace(/\.$/, '')
    return `${text}${units[unit]}`
}
