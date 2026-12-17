namespace RadiBoilerplate.Application.Common.Behaviors;

public interface ITransactionalRequest;

public interface IRollbackOnFailure : ITransactionalRequest;
