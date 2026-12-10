import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop'
import { BreakpointObserver } from '@angular/cdk/layout'
import { CdkScrollable } from '@angular/cdk/scrolling'
import { NgTemplateOutlet } from '@angular/common'
import {
	booleanAttribute,
	Component,
	computed,
	DestroyRef,
	effect,
	type ElementRef,
	inject,
	input,
	model,
	output,
	signal,
	viewChild,
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { type FormValueControl } from '@angular/forms/signals'
import { NgIcon, provideIcons } from '@ng-icons/core'
import {
	matCloseRound,
	matDragIndicatorRound,
	matEditRound,
	matErrorRound,
	matMovieRound,
	matPhotoLibraryRound,
	matUploadRound,
} from '@ng-icons/material-symbols/round'
import {
	DEFAULT_LIBRARY_MEDIA_ACCEPT,
	MEDIA_MAX_FILE_BYTES,
	MEDIA_UPLOAD_SOURCE,
	type LibraryMediaAsset,
	type MediaUploadEvent,
	type PickerContext,
} from '@pinveria/shared/util'
import { BrnDialogRef, BrnDialogService } from '@spartan-ng/brain/dialog'
import { HlmAttachmentImports } from '@spartan-ng/helm/attachment'
import { HlmCarousel, HlmCarouselImports } from '@spartan-ng/helm/carousel'
import { HlmDrawerImports } from '@spartan-ng/helm/drawer'
import { HlmProgressImports } from '@spartan-ng/helm/progress'
import { HlmTooltip } from '@spartan-ng/helm/tooltip'
import { firstValueFrom, map, type Subscription } from 'rxjs'
import { Button } from '../button/button'
import {
	createPreview,
	FileDragDropDirective,
	formatBytes,
	generateUniqueId,
	type FileUploadState,
	type FileWithPreview,
} from '../file/file-drag-drop.directive'
import { MediaPickerDialog } from '../media-picker-dialog/media-picker-dialog'
import { MediaThumbnail } from '../media-thumbnail/media-thumbnail'
import { TooltipOnOverflow } from '../tooltip/tooltip-on-overflow'

type PendingGalleryUpload = {
	id: string
	file: File
	previewUrl: string | undefined
	isImage: boolean
	isVideo: boolean
	status: 'uploading' | 'processing'
	progress: number | null
}

type GallerySlide =
	| { kind: 'asset'; id: string; asset: LibraryMediaAsset }
	| { kind: 'upload'; id: string; upload: PendingGalleryUpload }

@Component({
	selector: 'ui-media-gallery',
	imports: [
		NgTemplateOutlet,
		NgIcon,
		CdkScrollable,
		CdkDropList,
		CdkDrag,
		CdkDragHandle,
		Button,
		FileDragDropDirective,
		MediaThumbnail,
		TooltipOnOverflow,
		HlmAttachmentImports,
		HlmCarouselImports,
		HlmDrawerImports,
		HlmProgressImports,
		HlmTooltip,
	],
	templateUrl: './media-gallery.html',
	styleUrl: './media-gallery.css',
	providers: [
		provideIcons({
			matUploadRound,
			matPhotoLibraryRound,
			matEditRound,
			matCloseRound,
			matDragIndicatorRound,
			matErrorRound,
			matMovieRound,
		}),
	],
	host: {
		class: 'block w-full',
	},
})
export class MediaGallery implements FormValueControl<string[]> {
	readonly assets = input<LibraryMediaAsset[]>([])
	readonly folderId = input<string | null>(null)
	readonly accept = input(DEFAULT_LIBRARY_MEDIA_ACCEPT)
	readonly maxSize = input(MEDIA_MAX_FILE_BYTES)
	readonly fit = input<'contain' | 'cover'>('contain')
	readonly disabled = input(false, { transform: booleanAttribute })

	readonly assetsChange = output<LibraryMediaAsset[]>()

	readonly value = model<string[]>([])
	readonly touched = model(false)

	readonly #dialog = inject(BrnDialogService)
	readonly #uploadSource = inject(MEDIA_UPLOAD_SOURCE)
	readonly #breakpoints = inject(BreakpointObserver)
	readonly #destroy = inject(DestroyRef)

	readonly #knownAssets = new Map<string, LibraryMediaAsset>()
	readonly #uploadSubscriptions = new Map<string, Subscription>()
	#editorDialogRef: BrnDialogRef | null = null

	protected readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('fileInput')
	protected readonly carousel = viewChild<HlmCarousel>('gallery')
	protected readonly dropzone = viewChild<FileDragDropDirective>('dropzone')
	protected readonly editorDropzone = viewChild<FileDragDropDirective>('editorDropzone')

	protected readonly narrow = toSignal(
		this.#breakpoints.observe('(max-width: 767.98px)').pipe(map(result => result.matches)),
		{ initialValue: false },
	)

	protected readonly filesState = signal<FileUploadState>({
		files: [],
		isDragging: false,
		errors: [],
	})
	protected readonly editorFilesState = signal<FileUploadState>({
		files: [],
		isDragging: false,
		errors: [],
	})
	protected readonly pendingUploads = signal<PendingGalleryUpload[]>([])
	protected readonly uploadErrors = signal<string[]>([])
	protected readonly editorOpen = signal(false)
	protected readonly dragging = signal(false)
	readonly #knownVersion = signal(0)

	readonly #pickerMode = computed<'image' | 'media'>(() =>
		this.accept().toLowerCase().includes('video/') ? 'media' : 'image',
	)

	protected readonly resolvedAssets = computed<LibraryMediaAsset[]>(() => {
		this.#knownVersion()
		const ids = this.value()
		const inputAssets = this.assets()
		const byId = new Map<string, LibraryMediaAsset>()

		for (const item of inputAssets) {
			byId.set(item.id, item)
		}

		const result: LibraryMediaAsset[] = []

		for (const id of ids) {
			const asset = byId.get(id) ?? this.#knownAssets.get(id)

			if (asset) {
				result.push(asset)
			}
		}

		return result
	})

	protected readonly slides = computed<GallerySlide[]>(() => [
		...this.resolvedAssets().map((asset): GallerySlide => ({ kind: 'asset', id: asset.id, asset })),
		...this.pendingUploads().map((upload): GallerySlide => ({ kind: 'upload', id: upload.id, upload })),
	])

	protected readonly hasItems = computed(() => this.slides().length > 0)

	protected readonly errorMessages = computed<string[]>(() => [
		...this.filesState().errors,
		...this.editorFilesState().errors,
		...this.uploadErrors(),
	])

	protected readonly maxSizeFormatted = computed(() => formatBytes(this.maxSize()))

	constructor() {
		effect(() => {
			const list = this.assets()

			if (!list.length) return

			for (const item of list) {
				this.#knownAssets.set(item.id, item)
			}

			this.#knownVersion.update(version => version + 1)
		})

		this.#destroy.onDestroy(() => {
			for (const id of Array.from(this.#uploadSubscriptions.keys())) {
				this.cancelUpload(id)
			}

			this.#editorDialogRef?.close()
			this.#editorDialogRef = null
		})
	}

	protected currentSlideNumber(currentSlide: number, total: number): number {
		return Math.min(Math.max(1, currentSlide + 1), total)
	}

	protected triggerFileInput(): void {
		if (this.disabled()) return

		this.touched.set(true)
		this.fileInput().nativeElement.click()
	}

	protected onFileSelected(event: Event): void {
		const inputElement = event.target as HTMLInputElement

		if (inputElement.files && inputElement.files.length > 0) {
			this.uploadErrors.set([])
			const targetDropzone = this.editorDropzone() ?? this.dropzone()

			if (targetDropzone) {
				targetDropzone.addFiles(inputElement.files)
			} else {
				this.#handleRawFiles(Array.from(inputElement.files))
			}

			inputElement.value = ''
		}
	}

	protected onFilesAdded(added: FileWithPreview[]): void {
		this.touched.set(true)
		this.uploadErrors.set([])

		for (const item of added) {
			if (item.file instanceof File) {
				this.#startUpload(item.id, item.file, item.preview)
			}
		}

		this.#scrollCarouselToEnd()
	}

	protected cancelUpload(uploadId: string): void {
		const subscription = this.#uploadSubscriptions.get(uploadId)

		subscription?.unsubscribe()
		this.#cleanupUpload(uploadId)
	}

	protected async pickFromLibrary(): Promise<void> {
		if (this.disabled()) return

		this.touched.set(true)

		const picked = await firstValueFrom(
			this.#dialog.open<PickerContext, LibraryMediaAsset | undefined>(
				MediaPickerDialog,
				undefined,
				{
					mode: this.#pickerMode(),
					folderId: this.folderId(),
					accept: this.accept(),
				},
				{ ariaLabel: 'Choose from library' },
			).closed$,
		)

		if (!picked) return

		this.#appendAsset(picked)
		this.#scrollCarouselToEnd()
	}

	protected openEditor(template: unknown): void {
		if (this.disabled()) return

		this.touched.set(true)

		if (this.narrow()) {
			this.editorOpen.set(true)

			return
		}

		this.#editorDialogRef?.close()
		this.#editorDialogRef = this.#dialog.open(template as never, undefined, undefined, {
			ariaLabel: 'Edit media',
		})
	}

	protected closeEditor(): void {
		this.editorOpen.set(false)
		this.#editorDialogRef?.close()
		this.#editorDialogRef = null
	}

	protected detach(assetId: string): void {
		if (this.disabled()) return

		this.touched.set(true)
		const nextIds = this.value().filter(id => id !== assetId)

		this.value.set(nextIds)
		this.assetsChange.emit(this.resolvedAssets())
	}

	protected onDropSort(event: CdkDragDrop<LibraryMediaAsset[]>): void {
		if (this.disabled() || event.previousIndex === event.currentIndex) return

		this.touched.set(true)
		const nextIds = [...this.value()]

		moveItemInArray(nextIds, event.previousIndex, event.currentIndex)
		this.value.set(nextIds)
		this.assetsChange.emit(this.resolvedAssets())
	}

	protected formatSize(bytes: number): string {
		return formatBytes(bytes)
	}

	protected formatSubtype(contentType: string): string {
		return (contentType.split('/')[1] ?? contentType).toUpperCase()
	}

	#handleRawFiles(files: File[]): void {
		let started = false

		for (const file of files) {
			if (file.size > this.maxSize()) {
				this.uploadErrors.update(prev => [
					...prev,
					`File "${file.name}" exceeds the maximum size of ${this.maxSizeFormatted()}.`,
				])
				continue
			}

			this.#startUpload(generateUniqueId(file), file, createPreview(file))
			started = true
		}

		if (started) {
			this.#scrollCarouselToEnd()
		}
	}

	#startUpload(uploadId: string, file: File, previewUrl: string | undefined): void {
		this.pendingUploads.update(items => [
			...items,
			{
				id: uploadId,
				file,
				previewUrl,
				isImage: file.type.startsWith('image/'),
				isVideo: file.type.startsWith('video/'),
				status: 'uploading',
				progress: 0,
			},
		])

		const subscription = this.#uploadSource
			.upload({
				file,
				folderId: this.folderId(),
			})
			.subscribe(event => this.#handleUploadEvent(uploadId, event))

		this.#uploadSubscriptions.set(uploadId, subscription)
	}

	#handleUploadEvent(uploadId: string, event: MediaUploadEvent): void {
		switch (event.status) {
			case 'uploading':
				this.pendingUploads.update(items =>
					items.map(item =>
						item.id === uploadId ? { ...item, status: 'uploading', progress: event.progress } : item,
					),
				)
				break

			case 'processing':
				this.pendingUploads.update(items =>
					items.map(item =>
						item.id === uploadId ? { ...item, status: 'processing', progress: 100 } : item,
					),
				)
				break

			case 'completed':
				this.#cleanupUpload(uploadId)
				this.#appendAsset(event.asset)
				break

			case 'error':
				this.#cleanupUpload(uploadId)
				this.uploadErrors.update(prev => [...prev, event.message])
				break
		}
	}

	#cleanupUpload(uploadId: string): void {
		this.#uploadSubscriptions.delete(uploadId)
		const pending = this.pendingUploads().find(item => item.id === uploadId)

		if (pending?.previewUrl && pending.previewUrl.startsWith('blob:')) {
			URL.revokeObjectURL(pending.previewUrl)
		}

		this.pendingUploads.update(items => items.filter(item => item.id !== uploadId))
		this.dropzone()?.removeFile(uploadId)
		this.editorDropzone()?.removeFile(uploadId)
	}

	#appendAsset(asset: LibraryMediaAsset): void {
		this.#knownAssets.set(asset.id, asset)
		this.#knownVersion.update(version => version + 1)

		if (!this.value().includes(asset.id)) {
			this.value.update(ids => [...ids, asset.id])
			this.assetsChange.emit(this.resolvedAssets())
		}
	}

	#scrollCarouselToEnd(): void {
		if (typeof requestAnimationFrame === 'undefined') return

		requestAnimationFrame(() => {
			const targetIndex = Math.max(0, this.slides().length - 1)

			this.carousel()?.scrollTo(targetIndex)
		})
	}
}
