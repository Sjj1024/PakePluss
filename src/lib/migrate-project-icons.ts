import { isTauri } from '@tauri-apps/api/core'
import { isDataUrl, resolveIconPair } from '@/lib/file-api'
import { useProjectStore, type Project } from '@/stores/project-store'

/**
 * Move any data-URL icons still in the project store onto disk so localStorage
 * only keeps short filesystem paths.
 */
export async function migrateProjectIconsToDisk(): Promise<void> {
    if (!isTauri()) return

    const { projects, setProjects } = useProjectStore.getState()
    if (
        !projects.some(
            (p) =>
                isDataUrl(p.icon) ||
                isDataUrl(p.iconSource) ||
                isDataUrl(p.launch.splashImage),
        )
    ) {
        return
    }

    const next: Project[] = []
    let changed = false

    for (const project of projects) {
        const source = project.iconSource
        if (
            !isDataUrl(project.icon) &&
            !isDataUrl(source) &&
            !isDataUrl(project.launch.splashImage)
        ) {
            next.push(project)
            continue
        }
        try {
            const { icon, iconSource } = await resolveIconPair(
                project.icon,
                source,
                project.id,
            )
            changed = true
            next.push({
                ...project,
                icon,
                iconSource,
            })
        } catch (err) {
            console.error('migrate project icon failed', project.id, err)
            next.push(project)
        }
    }

    if (changed) setProjects(next)
}
