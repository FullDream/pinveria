import { computed, effect, signal, type Signal, type WritableSignal } from '@angular/core'
import type { LibraryFolder, MediaPickerSource } from '@pinveria/shared/util'
import { injectQuery } from '@tanstack/angular-query'

export type PickerFolderNavigation = {
	path: WritableSignal<LibraryFolder[]>
	activeFolderId: Signal<string | undefined>
	waitingForInitialFolder: Signal<boolean>
	openFolder: (folder: LibraryFolder) => void
	navigateTo: (index: number) => void
}

export function createPickerFolderNavigation(
	source: MediaPickerSource,
	initialFolderId: string | null,
): PickerFolderNavigation {
	const userNavigated = signal(false)
	const path = signal<LibraryFolder[]>([])

	const initialFolderQuery = injectQuery(() => {
		if (!initialFolderId) {
			return {
				queryKey: ['media', 'folder', null] as const,
				enabled: false,
				queryFn: async () => Promise.reject(new Error('No initial folder specified.')),
			}
		}

		return {
			...source.folder(initialFolderId),
			retry: false,
		}
	})

	const waitingForInitialFolder = computed(
		() => !!initialFolderId && !userNavigated() && initialFolderQuery.isPending(),
	)

	const activeFolderId = computed(() => {
		const current = path()[path().length - 1]?.id

		if (userNavigated()) return current

		if (current) return current

		if (initialFolderQuery.isError()) return undefined

		return initialFolderId ?? undefined
	})

	effect(() => {
		if (userNavigated()) return

		const data = initialFolderQuery.data()

		if (data) {
			path.set([...data.ancestors, data.folder])
		} else if (initialFolderQuery.isError()) {
			path.set([])
		}
	})

	return {
		path,
		activeFolderId,
		waitingForInitialFolder,
		openFolder(folder: LibraryFolder): void {
			userNavigated.set(true)
			path.update(items => [...items, folder])
		},
		navigateTo(index: number): void {
			userNavigated.set(true)
			path.update(items => items.slice(0, index + 1))
		},
	}
}
