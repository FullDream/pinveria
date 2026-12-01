# Observability Spec Delta

## Purpose

Give operators a shared view of application traffic, request latency, and failures across the public SSR server, API, and map-style worker.

## ADDED Requirements

### Requirement: Measure application HTTP traffic

The system SHALL record one request duration measurement per completed in-scope HTTP request per service, independently of trace sampling. Operators SHALL be able to view request rate, 5xx rate and proportion, and p50 and p95 request latency by service and normalized route in the configured telemetry backend.

#### Scenario: Successful and failed requests

- **WHEN** API and SSR application routes return a combination of successful, client-error, and server-error responses
- **THEN** the measurements record the final response status, method, and route template for each request
- **AND** successful responses contribute to traffic and latency even when their traces are dropped

#### Scenario: Bound metric labels

- **WHEN** request URLs contain different game slugs, resource IDs, or query strings, or no application route matches
- **THEN** metric labels use a bounded route template or fixed unmatched group

#### Scenario: Separate infrastructure traffic

- **WHEN** health checks, static files, map tiles, or static media files are served
- **THEN** they do not contribute to application-route traffic, errors, or latency

### Requirement: Correlate SSR and API requests

The SSR server SHALL propagate active trace context to its server-side requests to the Pinveria API. The API SHALL continue that trace for its incoming request when the context is sampled.

#### Scenario: Public page calls the API

- **WHEN** a sampled SSR page request fetches data from the Pinveria API
- **THEN** its SSR server span, outbound HTTP span, and API server span share a trace ID and form a parent-child chain

### Requirement: Trace claimed map-style processing attempts

Each claimed map-style processing attempt SHALL produce a separate trace with the map ID, style ID, attempt ID, duration, and observable outcome. A failed attempt SHALL produce a structured log containing its style ID and trace ID.

#### Scenario: Style generation fails

- **WHEN** a claimed processing attempt encounters an error
- **THEN** the operator can find the error log by style ID and open that attempt's error trace
- **AND** existing failed-style state and safe error responses remain effective

#### Scenario: Failed style is retried

- **WHEN** a retry is accepted and claimed by the worker
- **THEN** the retry has a distinct attempt ID and trace
- **AND** its trace distinguishes successful completion, failure, and interrupted work when the worker observes those outcomes

### Requirement: Emit selected request diagnostics

The API and SSR server SHALL emit structured diagnostics for 5xx and slow application requests, with service, method, normalized route, status, duration, and active trace ID when available. Ordinary successful requests SHALL be counted in metrics without producing a per-request diagnostic log.

#### Scenario: Slow or failed request

- **WHEN** an in-scope request returns 5xx or exceeds the configured slow-request threshold
- **THEN** an operator can find its request diagnostic by service and route
- **AND** a request meeting both criteria produces one request diagnostic

### Requirement: Prevent sensitive telemetry fields from being emitted

Observability added by this change SHALL omit request and response bodies, raw query strings, credentials, authorization and cookie headers, and SQL statements or parameters from exported telemetry and new request logs.

#### Scenario: Request contains a test secret

- **WHEN** an operator exercises a route with sentinel values in a query string, body, or authorization or cookie header
- **THEN** those values are absent from its new diagnostics and exported telemetry

### Requirement: Keep telemetry delivery optional and isolated

When export is enabled, the services SHALL send telemetry to a configured OTLP destination using bounded asynchronous export. Disabling export or losing the destination SHALL preserve application responses, map-processing behavior, and local container diagnostics.

#### Scenario: Destination unavailable

- **WHEN** the OTLP endpoint is unreachable while the application receives traffic and processes a style
- **THEN** the application still handles requests and completes its processing work according to the existing contracts
- **AND** local diagnostic logs remain available through Docker

#### Scenario: Export disabled

- **WHEN** a deployment starts without an OTLP destination configured
- **THEN** both services start normally and make no telemetry export requests
