import { NgTemplateOutlet } from '@angular/common'
import {
	booleanAttribute,
	Component,
	computed,
	contentChild,
	DestroyRef,
	effect,
	type ElementRef,
	inject,
	input,
	model,
	output,
	signal,
	type TemplateRef,
	viewChild,
} from '@angular/core'
import { type FormValueControl } from '@angular/forms/signals'
import { NgIcon, provideIcons } from '@ng-icons/core'
import {
	matCloseRound,
	matErrorRound,
	matPhotoLibraryRound,
	matUploadRound,
} from '@ng-icons/material-symbols/round'
import {
	DEFAULT_IMAGE_ACCEPT,
	MEDIA_MAX_FILE_BYTES,
	MEDIA_UPLOAD_SOURCE,
	type LibraryImage,
	type LibraryMediaAsset,
	type MediaUploadEvent,
	type PickerContext,
} from '@pinveria/shared/util'
import { BrnDialogService } from '@spartan-ng/brain/dialog'
import { HlmProgressImports } from '@spartan-ng/helm/progress'
import { HlmTooltip } from '@spartan-ng/helm/tooltip'
import { firstValueFrom, type Subscription } from 'rxjs'
import { Button } from '../button/button'
import {
	FileDragDropDirective,
	formatBytes,
	type FileUploadState,
	type FileWithPreview,
} from '../file/file-drag-drop.directive'
import { MediaPickerDialog } from '../media-picker-dialog/media-picker-dialog'
import { MediaThumbnail } from '../media-thumbnail/media-thumbnail'

export type MediaUploadPreviewContext = {
	$implicit: LibraryImage
	asset: LibraryImage
}

type ActiveUpload = {
	file: File
	previewUrl: string | undefined
	status: 'uploading' | 'processing'
	progress: number | null
}

@Component({
	selector: 'ui-media-upload',
	imports: [
		NgTemplateOutlet,
		NgIcon,
		Button,
		FileDragDropDirective,
		MediaThumbnail,
		HlmProgressImports,
		HlmTooltip,
	],
	templateUrl: './media-upload.html',
	providers: [
		provideIcons({
			matUploadRound,
			matPhotoLibraryRound,
			matCloseRound,
			matErrorRound,
		}),
	],
	host: {
		class: 'block w-full',
	},
})
export class MediaUpload implements FormValueControl<string | null> {
	readonly asset = input<LibraryImage | null>(null)
	readonly folderId = input<string | null>(null)
	readonly accept = input(DEFAULT_IMAGE_ACCEPT)
	readonly maxSize = input(MEDIA_MAX_FILE_BYTES)
	readonly fit = input<'contain' | 'cover'>('contain')
	readonly aspectClass = input('min-h-52')
	readonly sizes = input('360px')
	readonly required = input(false, { transform: booleanAttribute })
	readonly disabled = input(false, { transform: booleanAttribute })

	readonly assetChange = output<LibraryImage | null>()

	readonly value = model<string | null>(null)
	readonly touched = model(false)

	readonly #dialog = inject(BrnDialogService)
	readonly #uploadSource = inject(MEDIA_UPLOAD_SOURCE)
	readonly #destroy = inject(DestroyRef)

	readonly #knownAssets = new Map<string, LibraryImage>()
	#uploadSubscription: Subscription | null = null

	protected readonly previewTemplate = contentChild<TemplateRef<MediaUploadPreviewContext>>('mediaPreview')
	protected readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('fileInput')
	protected readonly dropzone = viewChild.required(FileDragDropDirective)

	protected readonly filesState = signal<FileUploadState>({
		files: [],
		isDragging: false,
		errors: [],
	})
	protected readonly activeUpload = signal<ActiveUpload | null>(null)
	protected readonly uploadError = signal<string | null>(null)
	readonly #knownVersion = signal(0)

	protected readonly resolvedAsset = computed<LibraryImage | null>(() => {
		this.#knownVersion()
		const currentId = this.value()

		if (!currentId) return null

		const inputAsset = this.asset()

		if (inputAsset?.id === currentId) return inputAsset

		return this.#knownAssets.get(currentId) ?? null
	})

	protected readonly errorMessages = computed<string[]>(() => {
		const directiveErrors = this.filesState().errors
		const error = this.uploadError()

		return error ? [...directiveErrors, error] : directiveErrors
	})

	protected readonly maxSizeFormatted = computed(() => formatBytes(this.maxSize()))

	constructor() {
		effect(() => {
			const current = this.asset()

			if (current) {
				this.#rememberAsset(current)
			}
		})

		this.#destroy.onDestroy(() => this.cancelUpload())
	}

	protected triggerFileInput(): void {
		if (this.disabled()) return

		this.touched.set(true)
		this.fileInput().nativeElement.click()
	}

	protected onFileSelected(event: Event): void {
		const inputElement = event.target as HTMLInputElement

		if (inputElement.files && inputElement.files.length > 0) {
			this.uploadError.set(null)
			this.dropzone().addFiles([inputElement.files[0]])
			inputElement.value = ''
		}
	}

	protected onFilesAdded(added: FileWithPreview[]): void {
		const first = added[0]

		if (!first || !(first.file instanceof File)) return

		this.touched.set(true)
		this.#startUpload(first.file, first.preview)
	}

	protected cancelUpload(): void {
		this.#uploadSubscription?.unsubscribe()
		this.#uploadSubscription = null

		if (this.activeUpload()) {
			this.activeUpload.set(null)
			this.dropzone().clearFiles()
		}
	}

	protected async pickFromLibrary(): Promise<void> {
		if (this.disabled()) return

		this.touched.set(true)

		const picked = await firstValueFrom(
			this.#dialog.open<PickerContext, LibraryMediaAsset | undefined>(
				MediaPickerDialog,
				undefined,
				{
					mode: 'image',
					folderId: this.folderId(),
					accept: this.accept(),
				},
				{ ariaLabel: 'Choose from library' },
			).closed$,
		)

		if (!picked || picked.type !== 'image') return

		this.cancelUpload()
		this.#clearErrors()
		this.#applySelectedAsset(picked)
	}

	protected clearValue(): void {
		if (this.disabled() || this.required()) return

		this.touched.set(true)
		this.cancelUpload()
		this.#clearErrors()
		this.value.set(null)
		this.assetChange.emit(null)
	}

	#startUpload(file: File, previewUrl: string | undefined): void {
		this.#uploadSubscription?.unsubscribe()
		this.uploadError.set(null)
		this.activeUpload.set({
			file,
			previewUrl,
			status: 'uploading',
			progress: 0,
		})

		this.#uploadSubscription = this.#uploadSource
			.upload({
				file,
				folderId: this.folderId(),
			})
			.subscribe(event => this.#handleUploadEvent(event))
	}

	#handleUploadEvent(event: MediaUploadEvent): void {
		switch (event.status) {
			case 'uploading':
				this.activeUpload.update(current =>
					current ? { ...current, status: 'uploading', progress: event.progress } : null,
				)
				break

			case 'processing':
				this.activeUpload.update(current =>
					current ? { ...current, status: 'processing', progress: 100 } : null,
				)
				break

			case 'completed':
				this.#resetUploadState()

				if (event.asset.type === 'image') {
					this.#applySelectedAsset(event.asset)
				}

				break

			case 'error':
				this.#resetUploadState()
				this.uploadError.set(event.message)
				break
		}
	}

	#resetUploadState(): void {
		this.#uploadSubscription = null
		this.activeUpload.set(null)
		this.dropzone().clearFiles()
	}

	#applySelectedAsset(asset: LibraryImage): void {
		this.#rememberAsset(asset)
		this.value.set(asset.id)
		this.assetChange.emit(asset)
	}

	#rememberAsset(asset: LibraryImage): void {
		this.#knownAssets.set(asset.id, asset)
		this.#knownVersion.update(version => version + 1)
	}

	#clearErrors(): void {
		this.uploadError.set(null)
		this.filesState.update(state => ({ ...state, errors: [] }))
	}
}
