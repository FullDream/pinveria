import type { HttpErrorResponse } from '@angular/common/http'
import { InjectionToken } from '@angular/core'
import type { CreateQueryOptions } from '@tanstack/angular-query'

export type LibraryImage = {
	type: 'image'
	id: string
	name: string
	url: string
	alt: string
	placeholder: string | null
	width: number | null
	height: number | null
	folderId: string | null
	contentType: string
	byteLength: number
	createdAt: string
	updatedAt: string
}

export type LibraryVideo = {
	type: 'video'
	id: string
	name: string
	url: string
	folderId: string | null
	contentType: string
	byteLength: number
	preview: LibraryImage | null
	createdAt: string
	updatedAt: string
}

export type LibraryMediaAsset = LibraryImage | LibraryVideo

export type LibraryFolder = { type: 'folder'; id: string; name: string }
export type LibraryEntry = LibraryMediaAsset | LibraryFolder
export type LibraryPage = { items: LibraryEntry[]; offset: number; limit: number; total: number }
export type LibraryFolderPage = { items: LibraryFolder[]; offset: number; limit: number; total: number }

export type LibraryFolderContext = {
	folder: LibraryFolder
	ancestors: LibraryFolder[]
}

export type LibraryParams = {
	folderId?: string
	offset?: number
	limit?: number
	search?: string
	accept?: string
}

export type PickerContext = {
	mode: 'image' | 'media'
	folderId?: string | null
	accept?: string
}

export type FolderPickerContext = {
	selectedFolderId?: string | null
}

type PickerQuery<T> = Pick<CreateQueryOptions<T, HttpErrorResponse>, 'queryKey' | 'queryFn'>

export type MediaPickerSource = {
	list: (params: LibraryParams) => PickerQuery<LibraryPage>
	folder: (id: string) => PickerQuery<LibraryFolderContext>
	listFolders: (params: LibraryParams) => PickerQuery<LibraryFolderPage>
	errorMessage: (error: unknown) => string
}

export const MEDIA_PICKER_SOURCE = new InjectionToken<MediaPickerSource>('Media picker source')
