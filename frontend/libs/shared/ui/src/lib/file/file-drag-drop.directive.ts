import { computed, Directive, input, model, type OnDestroy, type OnInit, output, signal } from '@angular/core'
import { hlm } from '@spartan-ng/helm/utils'
import type { ClassValue } from 'clsx'

export type FileMetadata = {
	name: string
	size: number
	type: string
	url: string
	id: string
}

export type FileWithPreview = {
	file: File | FileMetadata
	id: string
	preview?: string
}

export type FileUploadState = {
	files: FileWithPreview[]
	isDragging: boolean
	errors: string[]
}

@Directive({
	selector: '[uiFileDragDrop]',
	exportAs: 'uiFileDragDrop',
	host: {
		'[class]': 'hostClass()',
		'(dragover)': 'onDragOver($event)',
		'(dragleave)': 'onDragLeave($event)',
		'(drop)': 'onDrop($event)',
	},
})
export class FileDragDropDirective implements OnInit, OnDestroy {
	readonly maxFiles = input(Infinity)
	readonly maxSize = input(Infinity)
	readonly maxTotalSize = input(Infinity)
	readonly accept = input('*')
	readonly multiple = input(false)
	readonly initialFiles = input<FileMetadata[]>([])
	readonly disabled = input(false)
	readonly dragClass = input<ClassValue>('')

	readonly filesChanged = output<FileWithPreview[]>()
	readonly filesAdded = output<FileWithPreview[]>()

	readonly files = model<FileUploadState>({
		files: [],
		isDragging: false,
		errors: [],
	})

	readonly #isDragging = signal(false)

	protected readonly hostClass = computed(() => {
		if (this.disabled()) {
			return hlm('pointer-events-none opacity-50')
		}

		return this.#isDragging() ? hlm(this.dragClass()) : ''
	})

	ngOnInit(): void {
		const initialFiles = this.initialFiles()

		if (!initialFiles.length) {
			return
		}

		this.files.update(state => ({
			...state,
			files: initialFiles.map(file => ({
				file,
				id: file.id,
				preview: file.url,
			})),
		}))
	}

	ngOnDestroy(): void {
		this.#revokePreviews(this.files().files)
	}

	addFiles(newFiles: FileList | File[]): void {
		if (!newFiles || newFiles.length === 0) {
			return
		}

		const newFilesArray = Array.from(newFiles)
		const errors: string[] = []

		if (
			this.multiple() &&
			this.maxFiles() !== Infinity &&
			this.files().files.length + newFilesArray.length > this.maxFiles()
		) {
			errors.push(`You can only upload a maximum of ${this.maxFiles()} files.`)
			this.files.update(prev => ({
				...prev,
				errors,
			}))

			return
		}

		let currentTotalSize = this.multiple()
			? this.files().files.reduce((acc, file) => acc + file.file.size, 0)
			: 0
		const validFiles: FileWithPreview[] = []
		let totalSizeErrorAdded = false

		newFilesArray.forEach(file => {
			if (this.multiple()) {
				const isDuplicate = this.files().files.some(
					existingFile => existingFile.file.name === file.name && existingFile.file.size === file.size,
				)

				if (isDuplicate) {
					return
				}
			}

			if (file.size > this.maxSize()) {
				errors.push(
					this.multiple()
						? `Some files exceed the maximum size of ${formatBytes(this.maxSize())}.`
						: `File exceeds the maximum size of ${formatBytes(this.maxSize())}.`,
				)

				return
			}

			if (currentTotalSize + file.size > this.maxTotalSize()) {
				if (!totalSizeErrorAdded) {
					totalSizeErrorAdded = true
					errors.push('The total size of the files exceeds the maximum size.')
				}

				return
			}

			const error = this.validateFile(file)

			if (error) {
				errors.push(error)
			} else {
				currentTotalSize += file.size
				validFiles.push({
					file,
					id: generateUniqueId(file),
					preview: createPreview(file),
				})
			}
		})

		if (validFiles.length > 0) {
			this.filesAdded.emit(validFiles)

			this.files.update(prev => {
				if (!this.multiple()) {
					this.#revokePreviews(prev.files)
				}

				const nextFiles = !this.multiple() ? validFiles : [...prev.files, ...validFiles]

				this.filesChanged.emit(nextFiles)

				return {
					...prev,
					files: nextFiles,
					errors,
				}
			})
		} else if (errors.length > 0) {
			this.files.update(prev => ({
				...prev,
				errors,
			}))
		}
	}

	validateFile(file: File | FileMetadata): string | null {
		if (file.size > this.maxSize()) {
			return `File "${file.name}" exceeds the maximum size of ${formatBytes(this.maxSize())}.`
		}

		if (this.accept() !== '*') {
			const acceptedTypes = this.accept()
				.split(',')
				.map(type => type.trim())
				.filter(Boolean)

			const fileType = file.type.toLowerCase()
			const fileExtension = `.${file.name.split('.').pop()?.toLowerCase() ?? ''}`

			const isAccepted = acceptedTypes.some(type => {
				const normalized = type.toLowerCase()

				if (normalized.startsWith('.')) {
					return fileExtension === normalized
				}

				if (normalized.endsWith('/*')) {
					const baseType = normalized.split('/')[0]

					return fileType.startsWith(`${baseType}/`)
				}

				return fileType === normalized
			})

			if (!isAccepted) {
				return `File "${file.name}" is not an accepted file type.`
			}
		}

		return null
	}

	clearFiles(): void {
		this.files.update(prev => {
			this.#revokePreviews(prev.files)

			const newState = {
				...prev,
				files: [],
				errors: [],
			}

			this.filesChanged.emit(newState.files)

			return newState
		})
	}

	removeFile(id: string): void {
		this.files.update(prev => {
			const fileToRemove = prev.files.find(file => file.id === id)

			if (fileToRemove) {
				this.#revokePreviews([fileToRemove])
			}

			const newFiles = prev.files.filter(file => file.id !== id)

			this.filesChanged.emit(newFiles)

			return {
				...prev,
				files: newFiles,
				errors: [],
			}
		})
	}

	protected onDragOver(event: DragEvent): void {
		if (this.disabled() || !this.#hasExternalFiles(event)) {
			return
		}

		event.preventDefault()
		event.stopPropagation()

		if (!this.#isDragging()) {
			this.#isDragging.set(true)
			this.files.update(prev => ({ ...prev, isDragging: true }))
		}
	}

	protected onDragLeave(event: DragEvent): void {
		if (this.disabled() || !this.#hasExternalFiles(event)) {
			return
		}

		event.preventDefault()
		event.stopPropagation()

		const currentTarget = event.currentTarget as HTMLElement | null
		const relatedTarget = event.relatedTarget as Node | null

		if (currentTarget && relatedTarget && currentTarget.contains(relatedTarget)) {
			return
		}

		this.#isDragging.set(false)
		this.files.update(prev => ({ ...prev, isDragging: false }))
	}

	protected onDrop(event: DragEvent): void {
		if (this.disabled() || !this.#hasExternalFiles(event)) {
			return
		}

		event.preventDefault()
		event.stopPropagation()
		this.#isDragging.set(false)
		this.files.update(prev => ({ ...prev, isDragging: false }))

		if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
			if (this.multiple()) {
				this.addFiles(event.dataTransfer.files)
			} else {
				const file = event.dataTransfer.files[0]

				this.addFiles([file])
			}
		}
	}

	#hasExternalFiles(event: DragEvent): boolean {
		const types = event.dataTransfer?.types

		return !!types && Array.from(types).includes('Files')
	}

	#revokePreviews(items: FileWithPreview[]): void {
		items.forEach(item => {
			if (item.preview && item.file instanceof File && item.preview.startsWith('blob:')) {
				URL.revokeObjectURL(item.preview)
			}
		})
	}
}

export const formatBytes = (bytes: number, decimals = 2): string => {
	if (bytes === 0) {
		return '0 Bytes'
	}

	const k = 1024
	const dm = Math.max(decimals, 0)
	const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB']
	const i = Math.floor(Math.log(bytes) / Math.log(k))

	return Number.parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i]
}

export const generateUniqueId = (file: File | FileMetadata): string => {
	if (file instanceof File) {
		return `${file.name}-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`
	}

	return file.id
}

export const createPreview = (file: File | FileMetadata): string | undefined => {
	if (file instanceof File) {
		if (file.type.startsWith('image/') || file.type.startsWith('video/')) {
			return URL.createObjectURL(file)
		}

		return undefined
	}

	return file.url
}
