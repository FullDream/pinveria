# Application telemetry

The API and SSR server export logs, traces and metrics over OTLP/HTTP with protobuf. Local console output is available with `docker compose logs api web`. The two service names are `pinveria-api` and `pinveria-web`. The production environment is reported as `Production`.

## Enable and roll back export

In Grafana Cloud, open the OpenTelemetry connection and create an ingest token with metrics, logs and traces write scopes. Copy the base HTTPS OTLP endpoint (including its OTLP path) to the GitHub production environment variable `OTEL_EXPORTER_OTLP_ENDPOINT`. Use the connection's encoded `OTEL_EXPORTER_OTLP_HEADERS` value as a production environment **secret**. Deploy the application. Keep these values in the server runtime environment when running Compose manually.

Set `OTEL_TRACES_SAMPLER_ARG` between 0 and 1 to choose the fraction of root HTTP traces to retain (default 0.1). Set `TELEMETRY_SLOW_REQUEST_MS` to the slow request threshold (default 1000). Each claimed map processing attempt is sampled. Remove the OTLP endpoint and redeploy to stop remote export. Export is best effort. Docker continues to retain its configured number of local log files during an outage.

## Use Grafana

Import [the HTTP traffic dashboard](../infra/grafana/http-traffic.json), select the Cloud Prometheus data source and choose the environment and services. Panels use classic histogram buckets in seconds and the count per service and route. The error-rate panel uses errors per second. The interval count panel uses PromQL `increase`, which extrapolates between samples. Route totals include unsampled requests. The environment selector uses the resource label on `target_info`.

In Explore, select Loki and query `{service_name="pinveria-api"} | StyleId="<style UUID>"` for a failed map attempt. Expand the structured metadata and copy its trace ID to Tempo's trace ID search. In Loki data source settings, add a derived field of type Label matching `trace_id`, select an internal Tempo link and use `${__value.raw}` as the query. A retained request trace shows the web server span, its API client span and the API server span. A sampled-out HTTP request can still produce a diagnostic log.
