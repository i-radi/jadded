namespace Jadded.Application.Common.Behaviors;

public interface ITransactionalRequest;

public interface IRollbackOnFailure : ITransactionalRequest;
