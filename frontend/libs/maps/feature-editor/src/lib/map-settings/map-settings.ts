import { Component, computed, inject, input, linkedSignal, model, signal } from '@angular/core'
import { disabled, form, FormField, FormRoot, maxLength, pattern, required } from '@angular/forms/signals'
import {
	getMapErrorMessage,
	MapsQueryOptions,
	type Map as GameMap,
	type MediaFolderSummary,
} from '@pinveria/maps/data-access'
import { Button, Field, FolderPickerDialog } from '@pinveria/shared/ui'
import { getDirtyValues, type FolderPickerContext, type LibraryFolder } from '@pinveria/shared/util'
import { NgIcon, provideIcons } from '@ng-icons/core'
import {
	matCloseRound,
	matFolderRound,
	matSaveRound,
	matSettingsRound,
} from '@ng-icons/material-symbols/round'
import { BrnDialogService } from '@spartan-ng/brain/dialog'
import { HlmAccordionImports } from '@spartan-ng/helm/accordion'
import { HlmFieldImports } from '@spartan-ng/helm/field'
import { HlmInput } from '@spartan-ng/helm/input'
import { HlmSwitchImports } from '@spartan-ng/helm/switch'
import { HlmTooltip } from '@spartan-ng/helm/tooltip'
import { injectMutation } from '@tanstack/angular-query'
import { firstValueFrom } from 'rxjs'

type MapSettingsForm = {
	name: string
	slug: string
	published: boolean
	stylesFolderId: string | null
	categoriesFolderId: string | null
	markersFolderId: string | null
}

type FolderTarget = 'styles' | 'categories' | 'markers'

@Component({
	selector: 'maps-settings',
	imports: [
		Field,
		Button,
		NgIcon,
		FormField,
		FormRoot,
		HlmAccordionImports,
		HlmFieldImports,
		HlmInput,
		HlmSwitchImports,
		HlmTooltip,
	],
	templateUrl: './map-settings.html',
	providers: [provideIcons({ matSaveRound, matSettingsRound, matFolderRound, matCloseRound })],
	host: {
		class: 'flex min-h-10 basis-10 shrink-0 flex-col overflow-hidden transition-[flex-grow] duration-200 motion-reduce:transition-none',
		'[style.flex-grow]': 'sectionOpen() ? 1 : 0',
	},
})
export class MapSettings {
	readonly gameId = input.required<string>()
	readonly map = input.required<GameMap>()
	readonly sectionOpen = model(false)

	readonly #options = inject(MapsQueryOptions)
	readonly #dialogs = inject(BrnDialogService)

	protected readonly update = injectMutation(() => this.#options.update(this.gameId(), this.map().id))

	readonly #folderNames = signal<Record<string, string>>({})

	protected readonly nameModel = linkedSignal<GameMap, MapSettingsForm>({
		source: this.map,
		computation: (map, previous) => {
			const stylesFolderId = map.stylesFolder?.id ?? null
			const categoriesFolderId = map.categoriesFolder?.id ?? null
			const markersFolderId = map.markersFolder?.id ?? null

			if (!previous || previous.source.id !== map.id) {
				return {
					name: map.name,
					slug: map.slug,
					published: map.status === 'published',
					stylesFolderId,
					categoriesFolderId,
					markersFolderId,
				}
			}

			return {
				name: previous.value.name === previous.source.name ? map.name : previous.value.name,
				slug: previous.value.slug === previous.source.slug ? map.slug : previous.value.slug,
				published:
					previous.value.published === (previous.source.status === 'published')
						? map.status === 'published'
						: previous.value.published,
				stylesFolderId:
					previous.value.stylesFolderId === (previous.source.stylesFolder?.id ?? null)
						? stylesFolderId
						: previous.value.stylesFolderId,
				categoriesFolderId:
					previous.value.categoriesFolderId === (previous.source.categoriesFolder?.id ?? null)
						? categoriesFolderId
						: previous.value.categoriesFolderId,
				markersFolderId:
					previous.value.markersFolderId === (previous.source.markersFolder?.id ?? null)
						? markersFolderId
						: previous.value.markersFolderId,
			}
		},
	})

	protected readonly stylesFolderLabel = computed(() =>
		this.#resolveFolderName(this.nameModel().stylesFolderId, this.map().stylesFolder),
	)

	protected readonly categoriesFolderLabel = computed(() =>
		this.#resolveFolderName(this.nameModel().categoriesFolderId, this.map().categoriesFolder),
	)

	protected readonly markersFolderLabel = computed(() =>
		this.#resolveFolderName(this.nameModel().markersFolderId, this.map().markersFolder),
	)

	protected readonly fields = form(
		this.nameModel,
		path => {
			disabled(path, { when: () => this.update.isPending() })

			required(path.name, { message: 'Map name is required.' })
			pattern(path.name, /\S/, { message: 'Map name is required.' })
			maxLength(path.name, 200, { message: 'Name must be at most 200 characters.' })

			required(path.slug, { message: 'Map slug is required.' })
			maxLength(path.slug, 200, { message: 'Slug must be at most 200 characters.' })
			pattern(path.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/, {
				message: 'Use lowercase ASCII letters or digits separated by single hyphens.',
			})
		},
		{
			submission: {
				action: async fields => {
					const { name, slug, published, stylesFolderId, categoriesFolderId, markersFolderId } =
						getDirtyValues(fields)
					const nextStatus =
						published === undefined ? undefined : published ? ('published' as const) : ('draft' as const)
					const currentMap = this.map()

					const patch = {
						...(name !== undefined && name.trim() !== currentMap.name ? { name: name.trim() } : {}),
						...(slug !== undefined && slug.trim() !== currentMap.slug ? { slug: slug.trim() } : {}),
						...(nextStatus !== undefined && nextStatus !== currentMap.status ? { status: nextStatus } : {}),
						...(stylesFolderId !== undefined && stylesFolderId !== (currentMap.stylesFolder?.id ?? null)
							? { stylesFolderId }
							: {}),
						...(categoriesFolderId !== undefined &&
						categoriesFolderId !== (currentMap.categoriesFolder?.id ?? null)
							? { categoriesFolderId }
							: {}),
						...(markersFolderId !== undefined && markersFolderId !== (currentMap.markersFolder?.id ?? null)
							? { markersFolderId }
							: {}),
					}

					if (!Object.keys(patch).length) return

					const mapId = currentMap.id

					await this.update
						.mutateAsync(
							{ id: mapId, patch },
							{
								onSuccess: map => {
									if (this.map().id !== mapId) return

									this.nameModel.set({
										name: map.name,
										slug: map.slug,
										published: map.status === 'published',
										stylesFolderId: map.stylesFolder?.id ?? null,
										categoriesFolderId: map.categoriesFolder?.id ?? null,
										markersFolderId: map.markersFolder?.id ?? null,
									})
									fields().reset()
								},
							},
						)
						.catch(() => undefined)
				},
			},
		},
	)

	protected readonly error = computed(() => (this.update.error() ? getMapErrorMessage(this.update.error()) : ''))

	protected async chooseFolder(target: FolderTarget): Promise<void> {
		if (this.update.isPending()) return

		const picked = await firstValueFrom(
			this.#dialogs.open<FolderPickerContext, LibraryFolder | null | undefined>(
				FolderPickerDialog,
				undefined,
				{ selectedFolderId: this.#currentFolderId(target) },
				{ ariaLabel: `Choose ${target} default folder` },
			).closed$,
		)

		if (picked === undefined) return

		if (picked) {
			this.#folderNames.update(names => ({ ...names, [picked.id]: picked.name }))
		}

		this.#setFolder(target, picked?.id ?? null)
	}

	protected clearFolder(target: FolderTarget): void {
		if (this.update.isPending()) return

		this.#setFolder(target, null)
	}

	#currentFolderId(target: FolderTarget): string | null {
		switch (target) {
			case 'styles':
				return this.nameModel().stylesFolderId
			case 'categories':
				return this.nameModel().categoriesFolderId
			case 'markers':
				return this.nameModel().markersFolderId
		}
	}

	#setFolder(target: FolderTarget, folderId: string | null): void {
		switch (target) {
			case 'styles':
				this.nameModel.update(value => ({ ...value, stylesFolderId: folderId }))
				this.fields.stylesFolderId().markAsDirty()
				break

			case 'categories':
				this.nameModel.update(value => ({ ...value, categoriesFolderId: folderId }))
				this.fields.categoriesFolderId().markAsDirty()
				break

			case 'markers':
				this.nameModel.update(value => ({ ...value, markersFolderId: folderId }))
				this.fields.markersFolderId().markAsDirty()
				break
		}
	}

	#resolveFolderName(id: string | null, summary: MediaFolderSummary | null | undefined): string {
		if (!id) return 'Library root'

		if (summary?.id === id) return summary.name

		return this.#folderNames()[id] ?? 'Selected folder'
	}
}
