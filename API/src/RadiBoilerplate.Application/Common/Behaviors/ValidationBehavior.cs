using FluentValidation;
using MediatR;

namespace RadiBoilerplate.Application.Common.Behaviors;

public class ValidationBehavior<TRequest, TResponse> : IPipelineBehavior<TRequest, TResponse>
    where TRequest : IRequest<TResponse>
{
    private readonly IEnumerable<IValidator<TRequest>> _validators;

    public ValidationBehavior(IEnumerable<IValidator<TRequest>> validators)
    {
        _validators = validators;
    }

    public async Task<TResponse> Handle(TRequest request, RequestHandlerDelegate<TResponse> next, CancellationToken cancellationToken)
    {
        if (_validators.Any())
        {
            var context = new ValidationContext<TRequest>(request);
            var validationResults = await Task.WhenAll(_validators.Select(v => v.ValidateAsync(context, cancellationToken)));
            var failures = validationResults.SelectMany(r => r.Errors).Where(f => f != null).ToList();

            if (failures.Count != 0)
            {
                var details = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                var fieldCodes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                foreach (var failure in failures)
                {
                    var propertyName = ToCamelCase(failure.PropertyName);
                    if (!details.ContainsKey(propertyName))
                    {
                        details[propertyName] = failure.ErrorMessage;
                        if (!string.IsNullOrWhiteSpace(failure.ErrorCode))
                        {
                            fieldCodes[propertyName] = failure.ErrorCode;
                        }
                    }
                }

                throw new ValidationException(details, fieldCodes);
            }
        }

        return await next(cancellationToken);
    }

    private static string ToCamelCase(string name)
    {
        if (string.IsNullOrEmpty(name))
        {
            return name;
        }

        var dot = name.LastIndexOf('.');
        if (dot >= 0)
        {
            var prefix = name[..(dot + 1)];
            var last = name[(dot + 1)..];
            return prefix + (last.Length > 0 ? char.ToLowerInvariant(last[0]) + last[1..] : last);
        }

        return char.ToLowerInvariant(name[0]) + name[1..];
    }
}
