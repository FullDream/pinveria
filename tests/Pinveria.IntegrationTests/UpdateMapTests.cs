using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Pinveria.Application.Maps;
using Pinveria.Domain;

namespace Pinveria.IntegrationTests;

public class UpdateMapTests
{
	[Fact]
	public async Task RenameReturnsFullMapAndPreservesOwnedContentAndNoOpTimestamp()
	{
		await using var factory = new GameApiFactory("Development");

		await factory.MigrateAsync();
		var (game, group) = await CategoryTestData.ParentAsync(factory);
		using var client = await factory.CreateHttpsClientAsync();
		using var beforeRead = await client.GetAsync(MapTestData.PathFor(game.Id));
		var before = await MapTestData.ReadAsync(beforeRead);
		using var response = await client.PatchAsJsonAsync(MapTestData.PathFor(game.Id), new { name = " Renamed " });

		Assert.Equal(HttpStatusCode.OK, response.StatusCode);
		var after = await MapTestData.ReadAsync(response);

		Assert.Equal("Renamed", after.Name);
		Assert.Equal(before.CreatedAt, after.CreatedAt);
		Assert.Equal(before.Styles, after.Styles);
		Assert.True(after.UpdatedAt >= before.UpdatedAt);
		using var descPatch = await client.PatchAsJsonAsync(MapTestData.PathFor(game.Id), new { description = "Overworld map" });
		Assert.Equal("Overworld map", (await MapTestData.ReadAsync(descPatch)).Description);
		using var clearDesc = await client.PatchAsJsonAsync(MapTestData.PathFor(game.Id), new { description = (string?)null });
		after = await MapTestData.ReadAsync(clearDesc);
		Assert.Null(after.Description);
		using var noOp = await client.PatchAsJsonAsync(MapTestData.PathFor(game.Id), new { name = " Renamed ", description = (string?)null });

		Assert.Equal(after.UpdatedAt, (await MapTestData.ReadAsync(noOp)).UpdatedAt);
		using var groupRead = await client.GetAsync($"{MapTestData.PathFor(game.Id)}/category-groups");
		var groups = await groupRead.Content.ReadFromJsonAsync<JsonElement>();

		Assert.Contains(groups.EnumerateArray(), item => item.GetProperty("id").GetGuid() == group.Id);
		using var gameRead = await client.GetAsync($"/games/{game.Id}");
		var persistedGame = await gameRead.Content.ReadFromJsonAsync<JsonElement>();

		Assert.Equal(game.UpdatedAt, persistedGame.GetProperty("updatedAt").GetDateTimeOffset());
	}

	[Fact]
	public async Task DefaultMediaFoldersCanBeSetClearedAndResetWhenFolderIsDeleted()
	{
		await using var factory = new GameApiFactory("Development");

		await factory.MigrateAsync();
		await MediaTestData.EnsureMarkerAssetsAsync(factory);
		var game = await DeleteGameHandlerTests.SeedAsync(factory, "folder-game", PublicationStatus.Published);
		var map = await MapTestData.EnsureMapAsync(factory, game.Id);
		using var client = await factory.CreateHttpsClientAsync();
		var stylesFolder = await MediaFolderTests.CreateAsync(client, "Styles");
		var categoriesFolder = await MediaFolderTests.CreateAsync(client, "Categories");
		var markersFolder = await MediaFolderTests.CreateAsync(client, "Markers");

		using var initialRead = await client.GetAsync(MapTestData.PathFor(game.Id, map.Id));
		var initialMap = await MapTestData.ReadAsync(initialRead);

		Assert.Null(initialMap.StylesFolder);
		Assert.Null(initialMap.CategoriesFolder);
		Assert.Null(initialMap.MarkersFolder);

		using var assignedResponse = await client.PatchAsJsonAsync(MapTestData.PathFor(game.Id, map.Id), new
		{
			stylesFolderId = stylesFolder.Id,
			categoriesFolderId = categoriesFolder.Id,
			markersFolderId = markersFolder.Id
		});

		Assert.Equal(HttpStatusCode.OK, assignedResponse.StatusCode);
		var assigned = await MapTestData.ReadAsync(assignedResponse);

		Assert.NotNull(assigned.StylesFolder);
		Assert.Equal(stylesFolder.Id, assigned.StylesFolder!.Id);
		Assert.Equal("Styles", assigned.StylesFolder.Name);
		Assert.NotNull(assigned.CategoriesFolder);
		Assert.Equal(categoriesFolder.Id, assigned.CategoriesFolder!.Id);
		Assert.Equal("Categories", assigned.CategoriesFolder.Name);
		Assert.NotNull(assigned.MarkersFolder);
		Assert.Equal(markersFolder.Id, assigned.MarkersFolder!.Id);
		Assert.Equal("Markers", assigned.MarkersFolder.Name);

		using var noOpResponse = await client.PatchAsJsonAsync(MapTestData.PathFor(game.Id, map.Id), new
		{
			stylesFolderId = stylesFolder.Id,
			categoriesFolderId = categoriesFolder.Id,
			markersFolderId = markersFolder.Id
		});

		Assert.Equal(HttpStatusCode.OK, noOpResponse.StatusCode);
		var noOp = await MapTestData.ReadAsync(noOpResponse);

		Assert.Equal(assigned.UpdatedAt, noOp.UpdatedAt);

		using var clearCategoriesResponse = await client.PatchAsJsonAsync(MapTestData.PathFor(game.Id, map.Id), new
		{
			categoriesFolderId = (Guid?)null
		});

		Assert.Equal(HttpStatusCode.OK, clearCategoriesResponse.StatusCode);
		var clearedCategories = await MapTestData.ReadAsync(clearCategoriesResponse);

		Assert.Equal(stylesFolder.Id, clearedCategories.StylesFolder?.Id);
		Assert.Null(clearedCategories.CategoriesFolder);
		Assert.Equal(markersFolder.Id, clearedCategories.MarkersFolder?.Id);

		using var missingFolderResponse = await client.PatchAsJsonAsync(MapTestData.PathFor(game.Id, map.Id), new
		{
			stylesFolderId = Guid.CreateVersion7()
		});

		Assert.Equal(HttpStatusCode.NotFound, missingFolderResponse.StatusCode);

		using var assetAsFolderResponse = await client.PatchAsJsonAsync(MapTestData.PathFor(game.Id, map.Id), new
		{
			markersFolderId = MediaTestData.ImageId
		});

		Assert.Equal(HttpStatusCode.NotFound, assetAsFolderResponse.StatusCode);

		using var deleteStylesFolder = await client.DeleteAsync($"/media/folders/{stylesFolder.Id}");

		Assert.Equal(HttpStatusCode.NoContent, deleteStylesFolder.StatusCode);

		using var afterDeleteRead = await client.GetAsync(MapTestData.PathFor(game.Id, map.Id));
		var afterDelete = await MapTestData.ReadAsync(afterDeleteRead);

		Assert.Null(afterDelete.StylesFolder);
		Assert.Null(afterDelete.CategoriesFolder);
		Assert.Equal(markersFolder.Id, afterDelete.MarkersFolder?.Id);
	}

	[Theory]
	[InlineData("{}", "application/json", 422)]
	[InlineData("{\"name\":null}", "application/json", 422)]
	[InlineData("{\"name\":\"  \"}", "application/json", 422)]
	[InlineData("{\"width\":100}", "application/json", 400)]
	[InlineData("{\"name\":17}", "application/json", 400)]
	[InlineData("[]", "application/json", 400)]
	[InlineData("{", "application/json", 400)]
	[InlineData("{\"name\":\"Next\"}", "text/plain", 415)]
	[InlineData("{\"name\":\"Next\"}", "application/json; charset=utf-8", 200)]
	[InlineData("{\"name\":\"Next\"}", "application/merge-patch+json; charset=utf-8", 200)]
	public async Task EnforcesPatchContract(string json, string mediaType, int status)
	{
		await using var factory = new GameApiFactory("Development");

		await factory.MigrateAsync();
		var game = await DeleteGameHandlerTests.SeedAsync(factory, "patch-contract");

		await MapTestData.EnsureMapAsync(factory, game.Id);
		using var client = await factory.CreateHttpsClientAsync();
		using var body = new StringContent(json, Encoding.UTF8);

		body.Headers.ContentType = System.Net.Http.Headers.MediaTypeHeaderValue.Parse(mediaType);
		using var response = await client.PatchAsync(MapTestData.PathFor(game.Id), body);

		Assert.Equal(status, (int)response.StatusCode);
		using var read = await client.GetAsync(MapTestData.PathFor(game.Id));

		Assert.Equal(status == 200 ? "Next" : "World", (await MapTestData.ReadAsync(read)).Name);
	}

	[Fact]
	public async Task RejectsForeignMapsAndConcurrentDuplicateNamesAndExposesOpenApi()
	{
		await using var factory = new GameApiFactory("Development");

		await factory.MigrateAsync();
		var game = await DeleteGameHandlerTests.SeedAsync(factory, "rename-game");
		var other = await DeleteGameHandlerTests.SeedAsync(factory, "other-game");
		var map = await MapTestData.EnsureMapAsync(factory, game.Id);
		using var client = await factory.CreateHttpsClientAsync();
		using var foreign = await client.PatchAsJsonAsync(MapTestData.PathFor(other.Id, map.Id), new { name = "Next" });
		using var missing = await client.PatchAsJsonAsync(MapTestData.PathFor(game.Id, Guid.CreateVersion7()), new { name = "Next" });

		Assert.Equal(HttpStatusCode.NotFound, foreign.StatusCode);
		Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
		using var siblingCreation = await client.PostAsJsonAsync(MapTestData.CollectionFor(game.Id), new { name = "Sibling", slug = "sibling" });
		var sibling = await MapTestData.ReadAsync(siblingCreation);

		var responses = await Task.WhenAll(
			client.PatchAsJsonAsync(MapTestData.PathFor(game.Id, map.Id), new { name = "Shared" }),
			client.PatchAsJsonAsync(MapTestData.PathFor(game.Id, sibling.Id), new { name = " shared " }));

		try
		{
			Assert.Single(responses, response => response.StatusCode == HttpStatusCode.OK);
			Assert.Single(responses, response => response.StatusCode == HttpStatusCode.Conflict);
		}
		finally
		{
			foreach (var response in responses)
				response.Dispose();
		}

		using var schemaRead = await client.GetAsync("/openapi/v1.json");
		var document = await schemaRead.Content.ReadFromJsonAsync<JsonElement>();
		var operation = document.GetProperty("paths").GetProperty("/games/{gameId}/maps/{mapId}").GetProperty("patch");

		Assert.Equal("UpdateMap", operation.GetProperty("operationId").GetString());
		var schema = document.GetProperty("components").GetProperty("schemas").GetProperty("UpdateMapRequest");

		Assert.True(schema.GetProperty("properties").TryGetProperty("name", out _));
		Assert.True(schema.GetProperty("properties").TryGetProperty("stylesFolderId", out _));
		Assert.True(schema.GetProperty("properties").TryGetProperty("categoriesFolderId", out _));
		Assert.True(schema.GetProperty("properties").TryGetProperty("markersFolderId", out _));
		Assert.False(schema.GetProperty("properties").TryGetProperty("width", out _));
		Assert.False(schema.TryGetProperty("required", out var required) && required.EnumerateArray().Any(value => value.GetString() == "name"));
	}
}