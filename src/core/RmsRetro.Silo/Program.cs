using System.Globalization;
using RmsRetro.Silo.Extensions;
using RmsRetro.Silo.Grpc;
using RmsRetro.Silo.Grpc.Interceptors;
using Serilog;

var builder = WebApplication.CreateBuilder(args);
builder.Host.UseSerilog((_, config) =>
{
	config.WriteTo.Console(formatProvider: CultureInfo.InvariantCulture)
		.MinimumLevel.Information();
});
builder.Host.AddOrleans();
builder.Services.AddDefaultCorsPolicy("default");

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddGrpc(options =>
{
	options.Interceptors.Add<ExceptionHandlingInterceptor>();
	options.Interceptors.Add<OrleansMetadataInterceptor>();
}).AddJsonTranscoding();
builder.Services.AddGrpcReflection();

var app = builder.Build();

app.UseRouting();
app.UseCors("default");
app.UseGrpcWeb(new GrpcWebOptions()
{
	DefaultEnabled = true
});
app.MapGrpcService<ApiGrpcService>().RequireCors("default");
app.MapGrpcReflectionService();
app.Run();