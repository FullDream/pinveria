using Pinveria.Domain.ValueObjects;
using Pinveria.Domain.Games;
using Pinveria.Domain.Maps;
using Pinveria.Infrastructure.Persistence.Converters;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Pinveria.Infrastructure.Persistence.Configurations;

public sealed class MapConfiguration : IEntityTypeConfiguration<Map>
{
	public void Configure(EntityTypeBuilder<Map> builder)
	{
		builder.ToTable("Maps");
		builder.HasKey(map => map.Id);
		builder.Property(map => map.Id).ValueGeneratedNever();
		builder.HasIndex(map => map.GameId);
		builder.Property(map => map.Slug).HasConversion<SlugConverter>().HasMaxLength(Slug.MaxLength).IsRequired();
		builder.HasIndex(map => new { map.GameId, map.Slug }).IsUnique();
		builder.Property(map => map.Name).HasMaxLength(Map.NameMaxLength).IsRequired();
		builder.Property(map => map.NormalizedName).HasMaxLength(Map.NameMaxLength).IsRequired();
		builder.HasIndex(map => new { map.GameId, map.NormalizedName }).IsUnique();
		builder.HasOne<Game>().WithMany().HasForeignKey(map => map.GameId).OnDelete(DeleteBehavior.Cascade);
		builder.Property(map => map.Status).HasConversion<string>().HasMaxLength(32).IsRequired();

		builder.HasOne(map => map.StylesFolder).WithMany().HasForeignKey(map => map.StylesFolderId)
			.OnDelete(DeleteBehavior.SetNull);

		builder.HasOne(map => map.CategoriesFolder).WithMany().HasForeignKey(map => map.CategoriesFolderId)
			.OnDelete(DeleteBehavior.SetNull);

		builder.HasOne(map => map.MarkersFolder).WithMany().HasForeignKey(map => map.MarkersFolderId)
			.OnDelete(DeleteBehavior.SetNull);

		builder.HasMany(map => map.Styles).WithOne().HasForeignKey(style => style.MapId)
			.OnDelete(DeleteBehavior.Cascade);

		builder.Navigation(map => map.Styles).HasField("styles").UsePropertyAccessMode(PropertyAccessMode.Field);
	}
}