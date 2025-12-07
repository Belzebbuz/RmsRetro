using System.Globalization;
using System.Text.Json;
using Grpc.Core;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Net.Http.Headers;
using RmsRetro.MessageHub.Channels;
using RmsRetro.MessageHub.Extensions;
using RmsRetro.MessageHub.Grpc;
using RmsRetro.MessageHub.Options;
using RmsRetro.MessageHub.Services;
using RmsRetro.Protos.Api;
using Serilog;

var builder = WebApplication.CreateBuilder(args);
builder.Host.UseSerilog((_, config) =>
{
	config.WriteTo.Console(formatProvider: CultureInfo.InvariantCulture)
		.MinimumLevel.Information();
});
builder.Services.AddControllers();

builder.Services.AddHubCors();
builder.Services.AddServices();
builder.Services.AddGrpc().AddJsonTranscoding();
builder.Services.AddGrpcReflection();
var apiSetting = builder.Configuration.GetSection(nameof(ApiOptions)).Get<ApiOptions>()
                      ?? throw new ArgumentNullException(nameof(ApiOptions));
builder.Services.AddGrpcClient<ApiService.ApiServiceClient>(o =>
{
	o.Address = new Uri(apiSetting.ConnectionString);
});
var app = builder.Build();


app.UseRouting();
app.UseCors("default");
app.UseGrpcWeb(new GrpcWebOptions()
{
	DefaultEnabled = true
});
app.MapGrpcService<HubApiGrpcService>().RequireCors("default");
app.MapGrpcReflectionService();

app.MapGet("/events/{id}/{user-id}", async ([FromRoute] string id, 
	HttpContext ctx, 
	IMessageChannelReader reader, 
	ApiService.ApiServiceClient client)=>
{
	ctx.Request.Headers.TryGetValue("x-player-id", out var userId);
	var userInfo = await client.GetUserStatusAsync(new(), new Metadata()
	{
		{ "x-player-id", userId.ToString() }
	});
	if (!userInfo.IsActive)
		throw new UnauthorizedAccessException();
	var subId = Guid.NewGuid().ToString();
	try
	{
		ctx.Response.Headers.Append(HeaderNames.ContentType, "text/event-stream");
		while (!ctx.RequestAborted.IsCancellationRequested)
		{
			await foreach (var message in reader.ReadAsync(subId, id))
			{
				await ctx.Response.WriteAsync("data: ");
				await JsonSerializer.SerializeAsync(ctx.Response.Body, message);
				await ctx.Response.WriteAsync("\n\n");
				await ctx.Response.Body.FlushAsync();
			}
		}
	}
	finally
	{
		reader.Unsubscribe(subId, id);
	}
});

app.Run();