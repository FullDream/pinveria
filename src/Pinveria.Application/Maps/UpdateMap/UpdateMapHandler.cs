using Pinveria.Domain.ValueObjects;
using Pinveria.Application.Abstractions.Persistence;
using Pinveria.Application.Maps.Processing;
using Pinveria.Application.Media;
using Pinveria.Domain.Maps;
using Pinveria.Domain.Media;
using Pinveria.Domain;
using Pinveria.Domain.Result;
using Mediator;
using Microsoft.EntityFrameworkCore;

namespace Pinveria.Application.Maps.UpdateMap;

public sealed class UpdateMapHandler(IApplicationDbContext context, IMapProgress progress)
	: ICommandHandler<UpdateMap, Result<MapDto>>
{
	public async ValueTask<Result<MapDto>> Handle(UpdateMap command, CancellationToken cancellationToken)
	{
		await using var transaction = await context.BeginTransactionAsync(cancellationToken);
		await context.LockMapAsync(command.MapId, cancellationToken);

		var requestedFolderIds = new[]
		{
			command.StylesFolderId.IsSpecified ? command.StylesFolderId.Value : null,
			command.CategoriesFolderId.IsSpecified ? command.CategoriesFolderId.Value : null,
			command.MarkersFolderId.IsSpecified ? command.MarkersFolderId.Value : null
		}.Where(id => id.HasValue).Select(id => id!.Value).Distinct().ToArray();

		var foldersById = new Dictionary<Guid, MediaFolder>();

		if (requestedFolderIds.Length > 0)
		{
			await context.LockMediaFoldersAsync(cancellationToken);

			foldersById = await context.MediaFolders.AsTracking()
				.Where(folder => requestedFolderIds.Contains(folder.Id))
				.ToDictionaryAsync(folder => folder.Id, cancellationToken);

			if (foldersById.Count != requestedFolderIds.Length)
				return MediaOperationErrors.FolderNotFound;
		}

		var map = await context.Maps.AsTracking().ForMap(command.GameId, command.MapId).WithStyles()
			.SingleOrDefaultAsync(cancellationToken);

		if (map is null)
			return MapOperationErrors.NotFound;

		var slug = Slug.Create(command.Slug.GetValueOrDefault(map.Slug));

		if (slug.IsFailure)
			return slug.Errors;

		if (await context.Maps.ForGame(command.GameId)
			.AnyAsync(other => other.Id != command.MapId && other.Slug == slug.Value, cancellationToken))
			return MapOperationErrors.SlugConflict;

		var name = command.Name.GetValueOrDefault(map.Name);

		if (name is not null && await context.Maps.ForGame(command.GameId)
			.AnyAsync(other => other.Id != command.MapId && other.NormalizedName == Map.NormalizeName(name), cancellationToken))
			return MapOperationErrors.NameConflict;

		if (command.StyleOrder.IsSpecified &&
			(command.StyleOrder.Value is null || command.StyleOrder.Value.Any(id => id is null)))
			return MapErrors.InvalidStyleOrder;

		var order = command.StyleOrder.IsSpecified
			? Optional<IReadOnlyList<Guid>?>.From(command.StyleOrder.Value!.Select(id => id.GetValueOrDefault()).ToArray())
			: default;

		var stylesFolder = command.StylesFolderId.IsSpecified
			? Optional<MediaFolder?>.From(command.StylesFolderId.Value is { } stylesId ? foldersById[stylesId] : null)
			: default;

		var categoriesFolder = command.CategoriesFolderId.IsSpecified
			? Optional<MediaFolder?>.From(command.CategoriesFolderId.Value is { } categoriesId ? foldersById[categoriesId] : null)
			: default;

		var markersFolder = command.MarkersFolderId.IsSpecified
			? Optional<MediaFolder?>.From(command.MarkersFolderId.Value is { } markersId ? foldersById[markersId] : null)
			: default;

		var result = map.Update(command.Name, command.DefaultStyleId, order,
			command.Slug.IsSpecified ? Optional<Slug?>.From(slug.Value) : default,
			command.Status, command.Description, stylesFolder, categoriesFolder, markersFolder);

		if (result.IsFailure)
			return result.Errors;

		if (result.Value)
			await context.SaveChangesAsync(cancellationToken);

		await transaction.CommitAsync(cancellationToken);

		return map.ToDto(progress);
	}
}