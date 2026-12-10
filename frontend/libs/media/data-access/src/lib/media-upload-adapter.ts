import { HttpEventType } from '@angular/common/http'
import { inject, Service } from '@angular/core'
import type { MediaUploadEvent, MediaUploadParams, MediaUploadSource } from '@pinveria/shared/util'
import { QueryClient } from '@tanstack/angular-query'
import { Observable, type Subscriber } from 'rxjs'
import { MediaService } from './generated/media/media.service'
import type { MediaAsset } from './generated/models'
import { getMediaErrorMessage } from './get-media-error-message'

@Service()
export class MediaUploadAdapter implements MediaUploadSource {
	readonly #service = inject(MediaService)
	readonly #queryClient = inject(QueryClient)

	readonly errorMessage = getMediaErrorMessage

	upload(params: MediaUploadParams): Observable<MediaUploadEvent> {
		return new Observable<MediaUploadEvent>(subscriber => {
			let processingEmitted = false
			const fallbackTotal = params.file.size || null

			subscriber.next({
				status: 'uploading',
				progress: 0,
				loaded: 0,
				total: fallbackTotal,
			})

			const subscription = this.#service
				.uploadMediaAsset(
					{
						file: params.file,
						folderId: params.folderId ?? undefined,
						name: params.name ?? undefined,
						alt: params.alt ?? undefined,
					},
					{ observe: 'events', reportProgress: true },
				)
				.subscribe({
					next: event => {
						switch (event.type) {
							case HttpEventType.UploadProgress: {
								const total = event.total ?? fallbackTotal
								const progress = total
									? Math.min(100, Math.round((event.loaded / total) * 100))
									: null

								subscriber.next({
									status: 'uploading',
									progress,
									loaded: event.loaded,
									total,
								})

								if (!processingEmitted && total !== null && event.loaded >= total) {
									processingEmitted = true
									subscriber.next({ status: 'processing' })
								}

								break
							}

							case HttpEventType.Response: {
								this.#handleResponse(event.body, subscriber)
								break
							}

							default:
								break
						}
					},
					error: error => this.#emitError(error, subscriber),
				})

			return () => subscription.unsubscribe()
		})
	}

	#handleResponse(asset: MediaAsset | null | undefined, subscriber: Subscriber<MediaUploadEvent>): void {
		if (!asset) {
			this.#emitError(new Error('Upload returned no asset'), subscriber)

			return
		}

		this.#invalidateMediaQueries()
		subscriber.next({ status: 'completed', asset })
		subscriber.complete()
	}

	#emitError(error: unknown, subscriber: Subscriber<MediaUploadEvent>): void {
		subscriber.next({
			status: 'error',
			error,
			message: getMediaErrorMessage(error),
		})
		subscriber.complete()
	}

	#invalidateMediaQueries(): void {
		void Promise.all([
			this.#queryClient.invalidateQueries({ queryKey: ['media', 'list'] }),
			this.#queryClient.invalidateQueries({ queryKey: ['media', 'folder'] }),
			this.#queryClient.invalidateQueries({ queryKey: ['media', 'attachments'] }),
		])
	}
}
