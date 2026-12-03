# Tasks

## 1. API telemetry

- [x] 1.1 Configure the ASP.NET Core OpenTelemetry providers and keep console logging enabled. Verify service and environment attributes, no outbound export with OTLP unset, and batched delivery to a local OTLP receiver when configured.
- [x] 1.2 Instrument application HTTP spans and duration measurements, and apply route normalization and infrastructure exclusions. With a local receiver, compare 2xx, 4xx, and 5xx measurements to submitted requests, check that dynamic URLs share a route label, and verify that changing the sample rate does not change metric coverage.
- [x] 1.3 Add one structured 5xx or slow-request diagnostic at request completion. Verify a slow 5xx produces one summary, an ordinary successful request produces none, and query, header, and body sentinels are absent from added API diagnostics and captured OTLP payloads.

## 2. Map-style processing

- [x] 2.1 Open a root activity after a real map-style claim and add stage spans and completion outcomes at the existing processing boundaries. Verify a published attempt, a stale publication, and an observed cancellation are distinguishable, and an idle poll emits no attempt trace.
- [x] 2.2 Correlate the existing structured failure log with its attempt activity. Exercise the existing map fault and retry cases and verify that the failure is searchable by style ID, the trace ID resolves to the failed attempt, and retry produces a distinct attempt and trace without changing failed-style or retry behavior.

## 3. SSR telemetry

- [x] 3.1 Configure server-only Node telemetry and instrument Hono application requests through response completion. Use a built server and local OTLP receiver to verify status, duration, slow and failed request summaries, normalized SSR route labels, and health and static exclusions. Verify the web production build and affected lint targets.
- [x] 3.2 Continue the Hono trace across Angular SSR API requests and the Hono internal API fetches. From the built server, check the parent-child chain on both paths under concurrent requests. Check that external image fetches carry no internal trace header and validate the captured SSR telemetry payloads for sensitive sentinel values.

## 4. Deploy and view telemetry

- [x] 4.1 Wire optional OTLP configuration through Compose and the existing deploy environment, and strip public trace headers at Caddy ingress. Document environment settings and rollback. Validate the Compose and proxy configurations, check that an unconfigured deployment still starts, and verify that a spoofed public trace header does not override the server sampling decision.
- [x] 4.2 Deliver an importable Grafana HTTP dashboard and a runbook for enabling export, selecting the environment, finding map failures by style ID, and linking Loki results to Tempo. In a configured Grafana test stack, import the dashboard and check request rate, 5xx count and proportion, and p50 and p95 against known test traffic. Open a retained map failure trace from its log.

## 5. End-to-end verification

- [x] 5.1 Exercise a sampled public page through Caddy, SSR, and API in a test deployment. Confirm the related spans and a correlated failure diagnostic in Grafana, and compare the ordinary request traffic with the dashboard regardless of sampling.
- [x] 5.2 Repeat representative HTTP requests and a map-style processing attempt with the configured OTLP destination unreachable. Verify unchanged results, accessible local Docker logs, and bounded export behavior.
