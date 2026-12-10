import { Component, computed, inject, signal } from '@angular/core'
import { disabled, form, FormField, FormRoot, maxLength, pattern, required, validate } from '@angular/forms/signals'
import {
	MapsQueryOptions,
	getMapStyleErrorMessage,
	type MapStyle,
	type Map as GameMap,
} from '@pinveria/maps/data-access'
import { Button, ColorPicker, Field, MediaUpload } from '@pinveria/shared/ui'
import { getDirtyValues, RASTER_IMAGE_ACCEPT, type LibraryImage } from '@pinveria/shared/util'
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog'
import { HlmFieldImports } from '@spartan-ng/helm/field'
import { HlmInput } from '@spartan-ng/helm/input'
import { injectMutation } from '@tanstack/angular-query'

type StyleEditorContext = { gameId: string; map: GameMap; style: MapStyle | null }
type StyleForm = { name: string; backgroundColor: string; sourceAssetId: string | null }

@Component({
	selector: 'maps-style-editor-dialog',
	imports: [Button, MediaUpload, HlmFieldImports, HlmInput, FormField, FormRoot, ColorPicker, Field],
	templateUrl: './style-editor-dialog.html',
	host: {
		class: 'block max-h-[calc(100dvh-2rem)] w-[min(30rem,calc(100vw-2rem))] overflow-auto rounded-4xl bg-popover p-6 text-popover-foreground ring-1 ring-foreground/5',
	},
})
export class StyleEditorDialog {
	protected readonly context = injectBrnDialogContext<StyleEditorContext>()
	protected readonly dialog = inject(BrnDialogRef)
	readonly #options = inject(MapsQueryOptions)

	readonly #create = injectMutation(() => this.#options.addStyle(this.context.gameId, this.context.map.id))
	readonly #update = injectMutation(() => this.#options.updateStyle(this.context.gameId, this.context.map.id))

	protected readonly rasterAccept = RASTER_IMAGE_ACCEPT
	protected readonly source = signal<LibraryImage | null>(this.context.style?.source ?? null)

	readonly #model = signal<StyleForm>({
		name: this.context.style?.name ?? '',
		backgroundColor: this.context.style?.backgroundColor ?? '#FFFFFF',
		sourceAssetId: this.context.style?.source.id ?? null,
	})

	protected readonly fields = form(
		this.#model,
		path => {
			disabled(path, { when: () => this.#create.isPending() || this.#update.isPending() })

			required(path.name, { message: 'Style name is required' })
			pattern(path.name, /\S/, { message: 'Style name is required' })
			maxLength(path.name, 200)

			required(path.backgroundColor, { message: 'Use a hex color such as #FFF or #FFFFFF' })
			pattern(path.backgroundColor, /^#(?:[a-f\d]{3}|[a-f\d]{6})$/i, {
				message: 'Use a hex color such as #FFF or #FFFFFF',
			})

			required(path.sourceAssetId, { message: 'Source image is required' })

			validate(path.sourceAssetId, () => {
				if (this.context.style) return undefined

				const source = this.source()

				if (source && !['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(source.contentType))
					return { kind: 'format', message: 'Use a JPEG, PNG, WebP or AVIF image.' }

				return undefined
			})
		},
		{
			submission: {
				action: async fields => {
					const callbacks = {
						onSuccess: () => {
							fields().reset()
							this.dialog.close(true)
						},
					}

					if (this.context.style) {
						const { name, backgroundColor } = getDirtyValues(fields)

						const patch = {
							...(name === undefined ? {} : { name: name.trim() }),
							...(backgroundColor === undefined ? {} : { backgroundColor }),
						}

						if (!Object.keys(patch).length) return

						await this.#update
							.mutateAsync({ styleId: this.context.style.id, patch }, callbacks)
							.catch(() => undefined)
					} else {
						const current = this.#model()

						if (!current.sourceAssetId) return

						await this.#create
							.mutateAsync(
								{
									mapId: this.context.map.id,
									data: {
										name: current.name.trim(),
										backgroundColor: current.backgroundColor,
										sourceAssetId: current.sourceAssetId,
									},
								},
								callbacks,
							)
							.catch(() => undefined)
					}
				},
			},
		},
	)

	protected readonly error = computed(() => {
		const error = this.context.style ? this.#update.error() : this.#create.error()

		return error ? getMapStyleErrorMessage(error) : ''
	})
}
