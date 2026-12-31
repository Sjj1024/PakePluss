/** Server `FileItem` from `POST/GET /files` (Server-API-Doc §1.6). */
export type FileItem = {
    name: string
    size: number
    contentType: string | null
    uploadedAt: string | null
}

export type UploadFileResponse = {
    success: true
    key: string
    url: string
}

export type FileErrorBody = {
    success?: false
    message?: string
    error?: string
    code?: number
}
