using Jadded.Domain.Categories;
using Jadded.Domain.Listings;

namespace Jadded.Application.Features.Listings;

public static class ListingPriceFloorHelper
{
    public static decimal GetEffectiveMinimumPrice(Category category, string? parentSlug, string condition)
    {
        ArgumentNullException.ThrowIfNull(category);

        if (!string.Equals(condition, ListingConditions.NeedsMaintenance, StringComparison.Ordinal))
        {
            return category.MinAllowedPriceEgp;
        }

        var floor = Math.Round(category.MinAllowedPriceEgp * 0.30m, 2, MidpointRounding.AwayFromZero);
        if (string.Equals(parentSlug, "large-appliances", StringComparison.OrdinalIgnoreCase))
        {
            floor = Math.Max(floor, 250m);
        }

        return floor;
    }
}
