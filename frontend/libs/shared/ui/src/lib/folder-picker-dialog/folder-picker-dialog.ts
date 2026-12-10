import { Component, computed, inject, signal } from '@angular/core'
import { FormsModule } from '@angular/forms'
import {
	MEDIA_PICKER_SOURCE,
	type FolderPickerContext,
	type LibraryFolder,
} from '@pinveria/shared/util'
import { NgIcon, provideIcons } from '@ng-icons/core'
import {
	matChevronLeftRound,
	matChevronRightRound,
	matCloseRound,
	matFolderRound,
	matSearchRound,
} from '@ng-icons/material-symbols/round'
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog'
import { HlmAttachmentImports } from '@spartan-ng/helm/attachment'
import { HlmInput } from '@spartan-ng/helm/input'
import { HlmSkeleton } from '@spartan-ng/helm/skeleton'
import { HlmTooltip } from '@spartan-ng/helm/tooltip'
import { injectQuery } from '@tanstack/angular-query'
import { Button } from '../button/button'
import { createPickerFolderNavigation } from '../media-picker-dialog/picker-folder-navigation'

@Component({
	selector: 'ui-folder-picker-dialog',
	imports: [Button, FormsModule, HlmInput, HlmAttachmentImports, HlmTooltip, NgIcon, HlmSkeleton],
	templateUrl: './folder-picker-dialog.html',
	styleUrl: '../media-picker-dialog/media-picker-dialog.css',
	providers: [
		provideIcons({
			matFolderRound,
			matSearchRound,
			matCloseRound,
			matChevronLeftRound,
			matChevronRightRound,
		}),
	],
	host: {
		class: 'flex max-h-[90dvh] w-[min(44rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-4xl bg-popover text-popover-foreground ring-1 ring-foreground/5',
	},
})
export class FolderPickerDialog {
	protected readonly dialog = inject(BrnDialogRef)
	readonly #context = injectBrnDialogContext<FolderPickerContext>({ optional: true })
	readonly #source = inject(MEDIA_PICKER_SOURCE)
	readonly #navigation = createPickerFolderNavigation(this.#source, this.#context?.selectedFolderId ?? null)

	protected readonly path = this.#navigation.path
	protected readonly skeletons = Array.from({ length: 8 }, (value, index) => index)
	protected readonly getMediaErrorMessage = this.#source.errorMessage

	protected readonly offset = signal(0)
	protected readonly search = signal('')

	protected readonly foldersQuery = injectQuery(() => ({
		...this.#source.listFolders({
			folderId: this.#navigation.activeFolderId(),
			offset: this.offset(),
			limit: 24,
			search: this.search().trim(),
		}),
		enabled: !this.#navigation.waitingForInitialFolder(),
	}))

	protected readonly currentFolder = computed(() => this.path()[this.path().length - 1] ?? null)
	protected readonly hasChoices = computed(() => !!this.foldersQuery.data()?.items.length)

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
	}

	protected confirmSelection(): void {
		this.dialog.close(this.currentFolder())
	}
}
