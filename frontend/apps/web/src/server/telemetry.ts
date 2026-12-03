import { context, isSpanContextValid, metrics, SpanKind, SpanStatusCode, trace } from '@opentelemetry/api'
import { logs, SeverityNumber } from '@opentelemetry/api-logs'
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-proto'
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-proto'
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto'
import { resourceFromAttributes } from '@opentelemetry/resources'
import { BatchLogRecordProcessor, LoggerProvider } from '@opentelemetry/sdk-logs'
import { MeterProvider, PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics'
import { BatchSpanProcessor, ParentBasedSampler, TraceIdRatioBasedSampler } from '@opentelemetry/sdk-trace-base'
import { NodeTracerProvider } from '@opentelemetry/sdk-trace-node'
import type { HttpBindings } from '@hono/node-server'
import type { MiddlewareHandler } from 'hono'
import { randomUUID } from 'node:crypto'

const service = 'pinveria-web'
const slowRequestMs = Number(process.env['TELEMETRY_SLOW_REQUEST_MS'] || 1000)

if (process.env['OTEL_EXPORTER_OTLP_ENDPOINT']?.trim()) {
	const resource = resourceFromAttributes({
		'service.name': service,
		'service.instance.id': randomUUID(),
		'deployment.environment.name': process.env['TELEMETRY_ENVIRONMENT'] || 'Production',
	})

	const traces = new NodeTracerProvider({
		resource,
		sampler: new ParentBasedSampler({
			root: new TraceIdRatioBasedSampler(Number(process.env['OTEL_TRACES_SAMPLER_ARG'] || 0.1)),
		}),
		spanProcessors: [new BatchSpanProcessor(new OTLPTraceExporter())],
	})

	traces.register()

	const meters = new MeterProvider({
		resource,
		readers: [new PeriodicExportingMetricReader({ exporter: new OTLPMetricExporter() })],
	})

	metrics.setGlobalMeterProvider(meters)

	const logProvider = new LoggerProvider({
		resource,
		processors: [new BatchLogRecordProcessor(new OTLPLogExporter())],
	})

	logs.setGlobalLoggerProvider(logProvider)
}

const tracer = trace.getTracer(service)

const duration = metrics.getMeter(service).createHistogram('http.server.request.duration', {
	unit: 's',
	advice: { explicitBucketBoundaries: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10] },
})

const routes = [
	'/',
	'/games',
	'/games/:slug',
	'/games/:slug/maps',
	'/games/:slug/maps/:mapSlug',
	'/robots.txt',
	'/sitemap.xml',
	'/og/home/:hashPng',
	'/og/games/:slug/:hashPng',
	'/og/games/:slug/maps/:mapSlug/:hashPng',
].map(route => ({ route, pattern: new RegExp('^' + route.replace(/\./g, '\\.').replace(/:\w+/g, '[^/]+') + '/?$') }))

export const observeRequest: MiddlewareHandler<{ Bindings: HttpBindings }> = async (c, next) => {
	const route = routes.find(entry => entry.pattern.test(c.req.path))?.route ?? 'unmatched'

	const method = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'TRACE', 'CONNECT'].includes(
		c.req.method,
	)
		? c.req.method
		: '_OTHER'

	const attrs = { 'http.route': route, 'http.request.method': method }
	const start = performance.now()
	const span = tracer.startSpan(method + ' ' + route, { kind: SpanKind.SERVER, attributes: attrs })
	const active = trace.setSpan(context.active(), span)
	const outgoing = c.env?.outgoing
	let finished = false

	const finish = (status: number): void => {
		if (finished) return

		finished = true

		const ms = performance.now() - start
		const fields = { ...attrs, 'http.response.status_code': status }

		duration.record(ms / 1000, fields, active)
		span.setAttributes(fields)

		if (status >= 500) span.setStatus({ code: SpanStatusCode.ERROR })

		if (status >= 500 || ms >= slowRequestMs) {
			const spanContext = span.spanContext()

			const attributes = {
				...fields,
				duration_ms: ms,
				...(isSpanContextValid(spanContext) ? { trace_id: spanContext.traceId } : {}),
			}

			console.warn(JSON.stringify({ message: 'HTTP request completed', ...attributes }))
			logs.getLogger(service).emit({
				context: active,
				severityNumber: status >= 500 ? SeverityNumber.ERROR : SeverityNumber.WARN,
				body: 'HTTP request completed',
				attributes,
			})
		}

		span.end()
	}

	outgoing?.once('finish', () => finish(outgoing.statusCode))
	outgoing?.once('close', () => {
		if (!finished) span.end()
	})

	try {
		await context.with(active, next)
	} finally {
		if (!outgoing) finish(c.res.status)
	}
}
