# Proposal

## Why

Pinveria currently relies on rotated Docker logs and a few application-level diagnostics. Operators need to see traffic, server errors, and latency by route, follow a page request from SSR into the API, and diagnose failed map processing from one interface.

## What Changes

- Collect request rate, status, and latency across API and SSR application routes, including successful requests. Keep health checks, static files, and tiles out of the application-route view.
- Add OpenTelemetry traces across Hono SSR and ASP.NET Core. Give each claimed map-style processing attempt its own trace and correlate existing failure logs with it.
- Export metrics, traces, and selected structured logs to Grafana Cloud over OTLP. Retain rotated local Docker logs and keep telemetry export optional and outside the request and job completion paths.
- Document Grafana setup and provide an HTTP dashboard and a way to find map-processing failures by style ID and open their traces.
- Browser instrumentation, a full Caddy access log, VPS and container metrics, queue metrics, MediatR behavior, and a self-managed collector or storage stack are outside this first phase.

## Capabilities

### New Capabilities

- `observability` covers operator-facing request metrics, server traces, map-processing diagnostics, and configurable telemetry delivery.

### Modified Capabilities

## Impact

Affects the ASP.NET Core host, the existing map-processing worker, the Node/Hono SSR entry point and SSR-to-API HTTP transport, and Docker Compose deployment configuration. Public contracts, map processing semantics, and database schema remain unchanged.
