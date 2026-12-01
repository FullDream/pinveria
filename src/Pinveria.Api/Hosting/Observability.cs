using System.Diagnostics;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Http.Features;
using OpenTelemetry;
using OpenTelemetry.Logs;
using OpenTelemetry.Metrics;
using OpenTelemetry.Resources;
using OpenTelemetry.Trace;
using Pinveria.Infrastructure.Maps.Processing;

namespace Pinveria.Api.Hosting;

internal static class Observability
{
	public static void AddObservability(this WebApplicationBuilder builder)
	{
		var config = builder.Configuration;

		if (string.IsNullOrWhiteSpace(config["OTEL_EXPORTER_OTLP_ENDPOINT"]))
			return;

		var ratio = config.GetValue("OTEL_TRACES_SAMPLER_ARG", 0.1);

		builder.Logging.AddFilter<OpenTelemetryLoggerProvider>((category, _) => category == "Pinveria.Diagnostics");
		builder.Services.AddOpenTelemetry()
			.ConfigureResource(resource => resource.AddService("pinveria-api")
				.AddAttributes([new KeyValuePair<string, object>("deployment.environment.name", builder.Environment.EnvironmentName)]))
			.WithLogging()
			.WithMetrics(metrics => metrics.AddMeter("Microsoft.AspNetCore.Hosting")
				.AddView("http.server.request.duration", new ExplicitBucketHistogramConfiguration
				{
					TagKeys = ["http.request.method", "http.response.status_code", "http.route"],
					Boundaries = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10]
				}))
			.WithTracing(tracing => tracing.AddAspNetCoreInstrumentation(options =>
					options.Filter = context => !Excluded(context.Request.Path))
				.AddSource(MapProcessor.Telemetry.Name)
				.SetSampler(new RequestSampler(ratio))
				.AddProcessor(new SafeHttpAttributes()))
			.UseOtlpExporter(OpenTelemetry.Exporter.OtlpExportProtocol.HttpProtobuf,
				new Uri(config["OTEL_EXPORTER_OTLP_ENDPOINT"]!));
	}

	public static void UseRequestDiagnostics(this WebApplication app)
	{
		var logger = app.Services.GetRequiredService<ILoggerFactory>().CreateLogger("Pinveria.Diagnostics");
		var threshold = app.Configuration.GetValue("TELEMETRY_SLOW_REQUEST_MS", 1000);

		app.Use(async (context, next) =>
		{
			if (Excluded(context.Request.Path))
			{
				if (context.Features.Get<IHttpMetricsTagsFeature>() is { } metrics)
					metrics.MetricsDisabled = true;
			}
			else
			{
				var start = Stopwatch.GetTimestamp();
				var activity = Activity.Current;

				context.Response.OnStarting(() =>
				{
					if (RequestEndpoint(context) is null)
					{
						context.Features.Get<IHttpMetricsTagsFeature>()?.Tags.Add(new("http.route", "unmatched"));
						activity?.SetTag("http.route", "unmatched");
					}

					return Task.CompletedTask;
				});

				context.Response.OnCompleted(() =>
				{
					var elapsed = Stopwatch.GetElapsedTime(start).TotalMilliseconds;
					var status = context.Response.StatusCode;

					if (status >= 500 || elapsed >= threshold)
					{
						var route = RequestEndpoint(context)?.RoutePattern.RawText ?? "unmatched";

						logger.Log(status >= 500 ? LogLevel.Error : LogLevel.Warning, "HTTP {Method} {Route} returned {Status} in {DurationMs} ms (trace {trace_id})",
							context.Request.Method, route, status, elapsed, activity?.TraceId.ToString());
					}

					return Task.CompletedTask;
				});
			}

			await next(context);
		});
	}

	private static RouteEndpoint? RequestEndpoint(HttpContext context) =>
		(context.Features.Get<IExceptionHandlerFeature>()?.Endpoint ?? context.GetEndpoint()) as RouteEndpoint;

	private static bool Excluded(PathString path) => path.StartsWithSegments("/healthz")
		|| path.StartsWithSegments("/map-tiles") || path.StartsWithSegments("/media/files");

	private sealed class RequestSampler(double ratio) : Sampler
	{
		private readonly Sampler http = new ParentBasedSampler(new TraceIdRatioBasedSampler(ratio));

		public override SamplingResult ShouldSample(in SamplingParameters parameters) =>
			parameters.Name == "map.process" ? new SamplingResult(SamplingDecision.RecordAndSample) : http.ShouldSample(parameters);
	}

	private sealed class SafeHttpAttributes : BaseProcessor<Activity>
	{
		public override void OnEnd(Activity activity)
		{
			if (activity.Kind != ActivityKind.Server)
				return;

			foreach (var tag in activity.TagObjects.ToArray())
				if (tag.Key is not ("http.request.method" or "http.response.status_code" or "http.route" or "error.type"))
					activity.SetTag(tag.Key, null);
		}
	}
}
