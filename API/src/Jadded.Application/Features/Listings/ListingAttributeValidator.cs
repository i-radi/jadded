using System.Text.Json;

namespace Jadded.Application.Features.Listings;

public static class ListingAttributeValidator
{
    public static string? Validate(string? categorySchemaJson, string? attributesJson)
    {
        var rawAttributes = string.IsNullOrWhiteSpace(attributesJson) ? "{}" : attributesJson;

        JsonDocument attrDoc;
        try
        {
            attrDoc = JsonDocument.Parse(rawAttributes);
        }
        catch (JsonException)
        {
            return "AttributesJson must be valid JSON.";
        }

        using (attrDoc)
        {
            if (attrDoc.RootElement.ValueKind != JsonValueKind.Object)
            {
                return "AttributesJson must be a JSON object.";
            }

            if (string.IsNullOrWhiteSpace(categorySchemaJson))
            {
                return null;
            }

            JsonDocument schemaDoc;
            try
            {
                schemaDoc = JsonDocument.Parse(categorySchemaJson);
            }
            catch (JsonException)
            {
                return null;
            }

            using (schemaDoc)
            {
                if (!schemaDoc.RootElement.TryGetProperty("fields", out var fields)
                    || fields.ValueKind != JsonValueKind.Array)
                {
                    return null;
                }

                foreach (var field in fields.EnumerateArray())
                {
                    var key = field.TryGetProperty("key", out var kProp) ? kProp.GetString() : null;
                    if (string.IsNullOrWhiteSpace(key))
                    {
                        continue;
                    }

                    var required = field.TryGetProperty("required", out var reqProp)
                                   && reqProp.ValueKind == JsonValueKind.True;
                    var type = field.TryGetProperty("type", out var typeProp)
                        ? typeProp.GetString() ?? "text"
                        : "text";

                    var hasValue = attrDoc.RootElement.TryGetProperty(key, out var val)
                                   && val.ValueKind != JsonValueKind.Null
                                   && val.ValueKind != JsonValueKind.Undefined;

                    if (hasValue && val.ValueKind == JsonValueKind.String && string.IsNullOrWhiteSpace(val.GetString()))
                    {
                        hasValue = false;
                    }

                    if (!hasValue)
                    {
                        if (required)
                        {
                            return $"Attribute '{key}' is required.";
                        }

                        continue;
                    }

                    switch (type.ToLowerInvariant())
                    {
                        case "number":
                            if (val.ValueKind != JsonValueKind.Number)
                            {
                                return $"Attribute '{key}' must be a number.";
                            }
                            break;

                        case "boolean":
                            if (val.ValueKind is not (JsonValueKind.True or JsonValueKind.False))
                            {
                                return $"Attribute '{key}' must be a boolean.";
                            }
                            break;

                        case "select":
                            if (val.ValueKind != JsonValueKind.String)
                            {
                                return $"Attribute '{key}' must be a string.";
                            }

                            if (field.TryGetProperty("options", out var options)
                                && options.ValueKind == JsonValueKind.Array)
                            {
                                var selected = val.GetString();
                                var matched = false;
                                foreach (var opt in options.EnumerateArray())
                                {
                                    if (opt.ValueKind == JsonValueKind.String
                                        && string.Equals(opt.GetString(), selected, StringComparison.Ordinal))
                                    {
                                        matched = true;
                                        break;
                                    }
                                }

                                if (!matched)
                                {
                                    return $"Attribute '{key}' must be one of the allowed options.";
                                }
                            }
                            break;

                        default:
                            if (val.ValueKind != JsonValueKind.String)
                            {
                                return $"Attribute '{key}' must be a string.";
                            }
                            break;
                    }
                }
            }
        }

        return null;
    }
}
