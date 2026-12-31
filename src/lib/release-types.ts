export type AppReleaseType =
    | 'android'
    | 'ios'
    | 'iosclip'
    | 'windows'
    | 'macos'
    | 'linux'
    | 'web'
    | string

export type AppRelease = {
    id: string
    projectId: string
    name: string
    downloadUrl: string
    /** Local packed file path; used to reveal the artifact in Finder/Explorer. */
    localPath?: string
    appType: AppReleaseType
    /** APP version at pack/publish time, e.g. `1.0.0`. Older records may omit it. */
    version?: string
    sizeBytes: number
    publishedAt: number
}

export type AppReleaseTypeLabels = Record<string, string>
