import { isTauri } from '@tauri-apps/api/core'
import { isDataUrl, resolveIconPair, resolveIconUrl } from '@/lib/file-api'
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
            const splashImage = isDataUrl(project.launch.splashImage)
                ? await resolveIconUrl(
                      project.launch.splashImage,
                      project.id,
                      'splash',
                  )
                : project.launch.splashImage
            changed = true
            next.push({
                ...project,
                icon,
                iconSource,
                launch: {
                    ...project.launch,
                    splashImage,
                },
            })
        } catch (err) {
            console.error('migrate project icon failed', project.id, err)
            next.push(project)
        }
    }

    if (changed) setProjects(next)
}
