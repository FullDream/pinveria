import { authInterceptor, provideAuthBaseUrl } from '@pinveria/auth/data-access'
import { HttpErrorResponse, HttpStatusCode, provideHttpClient, withInterceptors, withXhr } from '@angular/common/http'
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core'
import { provideRouter, TitleStrategy, withComponentInputBinding } from '@angular/router'
import { getGameQueryKey, gamesListKey, provideGamesBaseUrl } from '@pinveria/games/data-access'
import { MEDIA_PICKER_SOURCE, MEDIA_UPLOAD_SOURCE } from '@pinveria/shared/util'
import { PageTitleStrategy, provideMediaImageOptimization } from '@pinveria/shared/ui'
import { provideSignalR } from '@pinveria/shared/data-access'
import { MediaPickerAdapter, MediaUploadAdapter, provideMediaBaseUrl } from '@pinveria/media/data-access'
import { provideBrnDialogDefaultOptions } from '@spartan-ng/brain/dialog'
import { provideSpartanHlm } from '@spartan-ng/helm/utils'
import { MutationCache, provideTanStackQuery, QueryClient } from '@tanstack/angular-query'
import { withDevtools } from '@tanstack/angular-query-devtools'
import { AdminTitleStrategy } from './admin-title-strategy'
import { APP_ROUTES } from './app.routes'
import { FullscreenOverlayContainer, OverlayContainer } from '@angular/cdk/overlay'

const createQueryClient = (): QueryClient =>
	new QueryClient({
		defaultOptions: {
			queries: {
				retry: (count, error) =>
					!(
						error instanceof HttpErrorResponse &&
						(error.status === HttpStatusCode.Unauthorized || error.status === HttpStatusCode.Forbidden)
					) && count < 3,
			},
			mutations: { retry: false },
		},
		mutationCache: new MutationCache({
			onSuccess: async (data, variables, onMutateResult, mutation, { client }): Promise<void> => {
				const [domain, gameId, operation] = mutation.options.mutationKey ?? []

				if (
					domain === 'media' &&
					gameId === 'delete' &&
					typeof variables === 'object' &&
					variables !== null &&
					'type' in variables &&
					(variables as { type?: unknown }).type === 'folder'
				) {
					await client.invalidateQueries({ queryKey: ['maps'] })

					return
				}

				if (domain !== 'maps' || typeof gameId !== 'string') return

				if (!['create', 'update', 'delete', 'add-style', 'delete-style'].includes(String(operation))) return

				await Promise.all([
					client.invalidateQueries({ queryKey: getGameQueryKey(gameId), exact: true }),
					client.invalidateQueries({ queryKey: gamesListKey }),
				])
			},
		}),
	})

export const appConfig: ApplicationConfig = {
	providers: [
		provideBrowserGlobalErrorListeners(),
		provideMediaImageOptimization(),
		{ provide: MEDIA_PICKER_SOURCE, useExisting: MediaPickerAdapter },
		{ provide: MEDIA_UPLOAD_SOURCE, useExisting: MediaUploadAdapter },
		provideRouter(APP_ROUTES, withComponentInputBinding()),
		{ provide: PageTitleStrategy, useClass: AdminTitleStrategy },
		{ provide: TitleStrategy, useExisting: PageTitleStrategy },
		provideHttpClient(withXhr(), withInterceptors([authInterceptor])),
		provideAuthBaseUrl('/api'),
		provideSignalR(),
		provideSpartanHlm(),
		provideBrnDialogDefaultOptions({ backdropClass: 'bg-black/30', ariaLabelledBy: null }),
		provideTanStackQuery(createQueryClient, withDevtools()),
		{ provide: OverlayContainer, useClass: FullscreenOverlayContainer },
		provideGamesBaseUrl('/api'),
		provideMediaBaseUrl('/api'),
	],
}
