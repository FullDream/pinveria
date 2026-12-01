# Design

## Context

Public traffic arrives through Caddy. Caddy strips the external `/api` prefix before forwarding to ASP.NET Core and routes public pages to Hono. The Angular server config sets the internal API origin, and the Hono SEO and social preview handlers also make server-side API calls. The map worker claims a persisted attempt, generates and validates tiles, then publishes or records failure. Its existing error log includes `StyleId`. See [the proposal](proposal.md) and [the observability requirements](specs/observability/spec.md).

## Goals / Non-Goals

**Goals**

- Keep telemetry in the hosting and infrastructure layers. Reuse the existing HTTP and worker lifecycles.
- Use one consistent set of route-level measurements and keep them independent of trace sampling.
- Run the same application images with export enabled or disabled, using runtime configuration.

**Non-Goals**

- Change API contracts, database schema, worker retries, or public responses.
- Introduce domain-level logging dependencies or give browser bundles access to exporter configuration.

## Decisions

### Instrument requests at the server boundary

Use ASP.NET Core OpenTelemetry instrumentation for server spans and its built-in HTTP duration histogram for the request rate, error rate, and latency. Preserve route templates and final statuses. Add a request diagnostic only at completion for a 5xx or a slow request, including requests that fail before reaching a handler. Use existing ASP.NET Core exception handling for the response. A MediatR behavior would cover only calls into its pipeline and would overlap with the request diagnostic.

In Hono, capture the application route and trace context during request handling, and record duration and final status once when the Node response completes. Use the same metric dimensions as the API. Use Hono route patterns for SEO and social preview endpoints and bounded patterns for Angular's actual public routes, including redirects and the unmatched page. The Angular server render configuration uses a catch-all, so using that pattern alone would group all pages together. Exclude health checks and static responses in both services, including API tile and static media branches. Never use a raw request URL as a route label.

Use a 1,000 ms slow-request threshold initially and expose it as a runtime setting. A single summary covers requests that are both slow and failed. Keep the existing application diagnostics for failures outside the request boundary.

### Propagate trace context within the server request

Initialize Node telemetry only for the server runtime and use request-local async context for the Hono span. Instrument the Angular SSR HTTP client and Hono internal API fetches with client spans and W3C Trace Context. Use a server-only Angular interceptor and apply the same policy at the existing Hono API fetch call sites. Restrict propagation to the configured Pinveria API origin. The application should not attach internal trace context to external image fetches. Keep telemetry configuration out of the admin and public browser bundles.

Start application HTTP traces at a 10% root sampling rate, configurable per deployment. Respect the sampling decision on the internal SSR-to-API hop. Drop client-supplied trace context at the public Caddy boundary for this phase, since neither the public browser nor admin SPA is an instrumented upstream. Record metrics for every completed in-scope request whether or not its trace is sampled. Export slow and 5xx summaries even when no corresponding trace has been retained.

### Trace work from the map claim

Use a dedicated .NET `ActivitySource` for one root trace per real processing claim. Sample those traces independently at 100% in the first phase so a worker error can be investigated. Attach map, style, and attempt IDs to the span and use the existing structured error log inside the active activity. Use child spans around tile generation, output validation, and publication at their existing boundaries. Report the observed publication result, because the current publication method can schedule cleanup and return when a claim is stale. An observed cancellation is a distinct outcome. Idle polls and skipped stale queue entries produce no attempt trace. Request and worker traces have separate lifecycles, including after a worker restart.

### Send bounded telemetry directly to Grafana Cloud

Use distinct service names `pinveria-api` and `pinveria-web` and a deployment environment attribute. Export over OTLP HTTP using the deployment-provided endpoint and write credentials. Both services keep local console logging and add matching structured records to the exporter. Use periodic metrics export, batched spans and logs, bounded queues, and timeouts. Exporter failure may lose telemetry while the application continues serving traffic. A local collector can be added later if buffering or tail sampling becomes necessary.

Provision an importable HTTP dashboard for Grafana Cloud and document the metrics queries, the Loki filter for the structured style ID, and the Loki-to-Tempo link for `trace_id`. Keep IDs as structured attributes instead of metric labels or indexed Loki labels.

## Risks / Trade-offs

- Automatic instrumentation can capture URLs, headers, or other sensitive fields. Use an explicit attribute policy for both runtimes, including outbound HTTP, and verify captured payloads with sentinel values. Leave database instrumentation outside this phase.
- A sampled-out HTTP request can still produce a slow or error log. Grafana should offer a trace link when a corresponding trace is available. If retaining every slow or failed request later becomes a requirement, revisit sampling at the collector.
- Node SSR telemetry can behave differently in a production build. Verify the built image serves requests with active context and that Angular SSR fetches and Hono internal fetches each continue the correct parent trace.
- Metric series and trace volume grow with traffic. Keep labels bounded, separate high-volume infrastructure requests, and check ingestion before raising HTTP sampling.

## Migration Plan

1. Deploy API and web with export unset to verify current health checks, responses, and local logs.
2. Configure the Grafana Cloud OTLP endpoint and token through the existing deployment environment and GitHub Actions secret flow. Pass values to the two containers at runtime and keep them out of source, images, and deployment logs.
3. Enable export in a test deployment. Confirm the dashboard, one SSR-to-API trace, and one map-processing failure with a trace link before enabling production export.
4. To roll back telemetry delivery, remove the endpoint configuration and redeploy. No data migration is required.
