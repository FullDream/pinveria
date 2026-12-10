import { InjectionToken } from '@angular/core'
import type { Observable } from 'rxjs'
import type { LibraryMediaAsset } from './media-picker-source'

export const MEDIA_MAX_FILE_BYTES = 300 * 1024 * 1024

export const DEFAULT_IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/avif,image/svg+xml'

export const RASTER_IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/avif'

export const DEFAULT_LIBRARY_MEDIA_ACCEPT =
	'image/jpeg,image/png,image/webp,image/avif,image/svg+xml,video/mp4,video/webm'

export type MediaUploadParams = {
	file: File
	folderId?: string | null
	name?: string | null
	alt?: string | null
}

export type MediaUploadEvent =
	| { status: 'uploading'; progress: number | null; loaded: number; total: number | null }
	| { status: 'processing' }
	| { status: 'completed'; asset: LibraryMediaAsset }
	| { status: 'error'; error: unknown; message: string }

export type MediaUploadSource = {
	upload: (params: MediaUploadParams) => Observable<MediaUploadEvent>
	errorMessage: (error: unknown) => string
}

export const MEDIA_UPLOAD_SOURCE = new InjectionToken<MediaUploadSource>('Media upload source')
