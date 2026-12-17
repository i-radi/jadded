FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

# Copy solution and project files for layer caching
COPY API/Jadded.slnx API/
COPY API/Directory.Build.props API/
COPY API/src/Jadded.Domain/Jadded.Domain.csproj API/src/Jadded.Domain/
COPY API/src/Jadded.Application/Jadded.Application.csproj API/src/Jadded.Application/
COPY API/src/Jadded.Persistence/Jadded.Persistence.csproj API/src/Jadded.Persistence/
COPY API/src/Jadded.Infrastructure/Jadded.Infrastructure.csproj API/src/Jadded.Infrastructure/
COPY API/src/Jadded.BackgroundJobs/Jadded.BackgroundJobs.csproj API/src/Jadded.BackgroundJobs/
COPY API/src/Jadded.Api/Jadded.Api.csproj API/src/Jadded.Api/

RUN dotnet restore API/src/Jadded.Api/Jadded.Api.csproj

# Copy source and SQL baseline/migrations referenced by Api.csproj
COPY API/ API/
COPY db/ db/

RUN dotnet publish API/src/Jadded.Api/Jadded.Api.csproj \
    -c Release \
    -o /app/publish \
    --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

RUN groupadd --system appgroup && useradd --system --gid appgroup appuser
COPY --from=build --chown=appuser:appgroup /app/publish .
USER appuser

ENV ASPNETCORE_URLS=http://0.0.0.0:8080 \
    DOTNET_EnableDiagnostics=0 \
    DOTNET_gcServer=0 \
    DOTNET_GCHeapHardLimitPercent=75
EXPOSE 8080

ENTRYPOINT ["dotnet", "Jadded.Api.dll"]
