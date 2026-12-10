import { inject, Service } from '@angular/core'
import type {
	LibraryEntry,
	LibraryFolder,
	LibraryParams,
	MediaPickerSource,
} from '@pinveria/shared/util'
import { toPromise } from '@pinveria/shared/util'
import { MediaService } from './generated/media/media.service'
import type { MediaItem } from './generated/models'
import { getMediaErrorMessage } from './get-media-error-message'

const SOURCE_PAGE_LIMIT = 120
const DEFAULT_PICKER_LIMIT = 24

function matchesAccept(contentType: string, accept?: string): boolean {
	if (!accept) return true

	const types = accept
		.split(',')
		.map(token => token.trim().toLowerCase())
		.filter(Boolean)

	if (!types.length) return true

	const normalizedType = contentType.toLowerCase()

	return types.some(type => {
		if (type === '*/*' || type === '*') return true

		if (type.endsWith('/*')) {
			return normalizedType.startsWith(type.slice(0, -1))
		}

		return normalizedType === type
	})
}

function filterAndPaginate<T extends { name: string }>(
	items: T[],
	params: LibraryParams,
): { items: T[]; offset: number; limit: number; total: number } {
	const query = (params.search ?? '').trim().toLowerCase()
	const filtered = query ? items.filter(item => item.name.toLowerCase().includes(query)) : items
	const offset = params.offset ?? 0
	const limit = params.limit ?? DEFAULT_PICKER_LIMIT

	return {
		items: filtered.slice(offset, offset + limit),
		offset,
		limit,
		total: filtered.length,
	}
}

@Service()
export class MediaPickerAdapter implements MediaPickerSource {
	readonly #service = inject(MediaService)

	readonly errorMessage = getMediaErrorMessage

	list(params: LibraryParams): ReturnType<MediaPickerSource['list']> {
		return {
			queryKey: ['media', 'attachments', params],
			queryFn: async ({ signal }) => {
				const rawItems = await this.#fetchAllFolderItems(params.folderId, signal)
				const entries: LibraryEntry[] = []

				for (const item of rawItems) {
					switch (item.type) {
						case 'folder':
							entries.push({ type: 'folder', id: item.id, name: item.name })
							break
						case 'image':
						case 'video':
							if (matchesAccept(item.contentType, params.accept)) {
								entries.push(item)
							}

							break
					}
				}

				return filterAndPaginate(entries, params)
			},
		}
	}

	folder(id: string): ReturnType<MediaPickerSource['folder']> {
		return {
			queryKey: ['media', 'folder', id],
			queryFn: async ({ signal }) => {
				const details = await toPromise(this.#service.getMediaFolder(id), signal)

				return {
					folder: { type: 'folder', id: details.folder.id, name: details.folder.name },
					ancestors: details.ancestors.map(ancestor => ({
						type: 'folder',
						id: ancestor.id,
						name: ancestor.name,
					})),
				}
			},
		}
	}

	listFolders(params: LibraryParams): ReturnType<MediaPickerSource['listFolders']> {
		return {
			queryKey: ['media', 'folder-choices', params],
			queryFn: async ({ signal }) => {
				const rawItems = await this.#fetchAllFolderItems(params.folderId, signal)
				const folders: LibraryFolder[] = []

				for (const item of rawItems) {
					if (item.type === 'folder') {
						folders.push({ type: 'folder', id: item.id, name: item.name })
					}
				}

				return filterAndPaginate(folders, params)
			},
		}
	}

	async #fetchAllFolderItems(folderId: string | undefined, signal: AbortSignal): Promise<MediaItem[]> {
		const collected: MediaItem[] = []
		let sourceOffset = 0
		let total = 0

		do {
			const page = await toPromise(
				this.#service.listMedia({ folderId, offset: sourceOffset, limit: SOURCE_PAGE_LIMIT }),
				signal,
			)

			total = page.total
			collected.push(...page.items)
			sourceOffset += SOURCE_PAGE_LIMIT
		} while (sourceOffset < total)

		return collected
	}
}
