import { type Span, context, propagation, SpanKind, SpanStatusCode, trace } from '@opentelemetry/api'
import { resolveBackendApiUrl } from './server-env'

const tracer = trace.getTracer('pinveria-web')

type ApiCall = { span: Span; headers: Record<string, string> }

export function startApiCall(url: string, method: string): ApiCall | undefined {
	if (new URL(url, 'http://relative.invalid').origin !== new URL(resolveBackendApiUrl()).origin) return

	const span = tracer.startSpan('API ' + method, { kind: SpanKind.CLIENT })
	const headers: Record<string, string> = {}

	propagation.inject(trace.setSpan(context.active(), span), headers)

	return { span, headers }
}

export async function fetchApi(url: string, init?: RequestInit): Promise<Response> {
	const call = startApiCall(url, init?.method ?? 'GET')

	if (!call) return fetch(url, init)

	const headers = new Headers(init?.headers)

	for (const [name, value] of Object.entries(call.headers)) headers.set(name, value)

	try {
		const response = await fetch(url, { ...init, headers })

		call.span.setAttribute('http.response.status_code', response.status)

		if (!response.ok) call.span.setStatus({ code: SpanStatusCode.ERROR })

		return response
	} catch (error) {
		call.span.setStatus({ code: SpanStatusCode.ERROR })
		throw error
	} finally {
		call.span.end()
	}
}
