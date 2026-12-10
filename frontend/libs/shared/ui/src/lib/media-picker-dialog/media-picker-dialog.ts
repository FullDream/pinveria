import { Component, computed, inject, signal } from '@angular/core'
import { FormsModule } from '@angular/forms'
import {
	DEFAULT_IMAGE_ACCEPT,
	DEFAULT_LIBRARY_MEDIA_ACCEPT,
	MEDIA_PICKER_SOURCE,
	type LibraryFolder,
	type LibraryMediaAsset,
	type PickerContext,
} from '@pinveria/shared/util'
import { NgIcon, provideIcons } from '@ng-icons/core'
import {
	matCheckCircleRound,
	matChevronLeftRound,
	matChevronRightRound,
	matCloseRound,
	matFolderRound,
	matMovieRound,
	matSearchRound,
} from '@ng-icons/material-symbols/round'
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog'
import { HlmAttachmentImports } from '@spartan-ng/helm/attachment'
import { HlmInput } from '@spartan-ng/helm/input'
import { HlmSkeleton } from '@spartan-ng/helm/skeleton'
import { HlmTooltip } from '@spartan-ng/helm/tooltip'
import { injectQuery } from '@tanstack/angular-query'
import { Button } from '../button/button'
import { formatBytes } from '../file/file-drag-drop.directive'
import { MediaThumbnail } from '../media-thumbnail/media-thumbnail'
import { createPickerFolderNavigation } from './picker-folder-navigation'

@Component({
	selector: 'ui-media-picker-dialog',
	imports: [
		Button,
		MediaThumbnail,
		FormsModule,
		HlmInput,
		HlmAttachmentImports,
		HlmTooltip,
		NgIcon,
		HlmSkeleton,
	],
	templateUrl: './media-picker-dialog.html',
	styleUrl: './media-picker-dialog.css',
	providers: [
		provideIcons({
			matFolderRound,
			matMovieRound,
			matSearchRound,
			matCheckCircleRound,
			matCloseRound,
			matChevronLeftRound,
			matChevronRightRound,
		}),
	],
	host: {
		class: 'flex max-h-[90dvh] w-[min(52rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-4xl bg-popover text-popover-foreground ring-1 ring-foreground/5',
	},
})
export class MediaPickerDialog {
	protected readonly dialog = inject(BrnDialogRef)
	readonly #context = injectBrnDialogContext<PickerContext>({ optional: true })
	readonly #source = inject(MEDIA_PICKER_SOURCE)
	readonly #navigation = createPickerFolderNavigation(this.#source, this.#context?.folderId ?? null)

	protected readonly isMediaMode = this.#context?.mode === 'media'
	protected readonly path = this.#navigation.path
	protected readonly skeletons = Array.from({ length: 12 }, (value, index) => index)
	protected readonly getMediaErrorMessage = this.#source.errorMessage

	protected readonly offset = signal(0)
	protected readonly search = signal('')
	protected readonly selectedAsset = signal<LibraryMediaAsset | null>(null)

	protected readonly mediaQuery = injectQuery(() => ({
		...this.#source.list({
			folderId: this.#navigation.activeFolderId(),
			offset: this.offset(),
			limit: 24,
			search: this.search().trim(),
			accept: this.#context?.accept ?? (this.isMediaMode ? DEFAULT_LIBRARY_MEDIA_ACCEPT : DEFAULT_IMAGE_ACCEPT),
		}),
		enabled: !this.#navigation.waitingForInitialFolder(),
	}))

	protected readonly hasChoices = computed(() => !!this.mediaQuery.data()?.items.length)

	protected openFolder(folder: LibraryFolder): void {
		this.#navigation.openFolder(folder)
		this.resetPage()
	}

	protected navigateTo(index: number): void {
		this.#navigation.navigateTo(index)
		this.resetPage()
	}

	protected resetPage(): void {
		this.offset.set(0)
		this.search.set('')
		this.selectedAsset.set(null)
	}

	protected formatSize(bytes: number): string {
		return formatBytes(bytes)
	}

	protected formatSubtype(contentType: string): string {
		return (contentType.split('/')[1] ?? contentType).toUpperCase()
	}
}
