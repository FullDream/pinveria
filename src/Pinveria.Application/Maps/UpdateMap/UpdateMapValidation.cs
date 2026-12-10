using FluentValidation;
using Pinveria.Application.Common.Validation;
using Pinveria.Domain.Maps;

namespace Pinveria.Application.Maps.UpdateMap;

public sealed class UpdateMapValidation : AbstractValidator<UpdateMap>
{
	public UpdateMapValidation()
	{
		RuleFor(command => command).Must(command =>
				command.Name.IsSpecified || command.Slug.IsSpecified || command.DefaultStyleId.IsSpecified ||
				command.StyleOrder.IsSpecified || command.Status.IsSpecified || command.Description.IsSpecified ||
				command.StylesFolderId.IsSpecified || command.CategoriesFolderId.IsSpecified ||
				command.MarkersFolderId.IsSpecified)
			.WithErrorCode(MapOperationErrors.EmptyPatch.Code).WithMessage(MapOperationErrors.EmptyPatch.Message)
			.OverridePropertyName(string.Empty);

		this.OptionalRuleFor(command => command.Slug, rule => rule.ValidSlug(),
			value => value == null ? null : value.Trim());

		this.OptionalRuleFor(command => command.Name,
			rule => rule.NotEmpty().MaximumLength(Map.NameMaxLength),
			value => value == null ? null : value.Trim());

		this.OptionalRuleFor(command => command.Status, rule => rule.NotNull().IsInEnum());
	}
}