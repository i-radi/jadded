FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

# Copy solution and project files for layer caching
COPY API/RadiBoilerplate.slnx API/
COPY API/Directory.Build.props API/
COPY API/src/RadiBoilerplate.Domain/RadiBoilerplate.Domain.csproj API/src/RadiBoilerplate.Domain/
COPY API/src/RadiBoilerplate.Application/RadiBoilerplate.Application.csproj API/src/RadiBoilerplate.Application/
COPY API/src/RadiBoilerplate.Persistence/RadiBoilerplate.Persistence.csproj API/src/RadiBoilerplate.Persistence/
COPY API/src/RadiBoilerplate.Infrastructure/RadiBoilerplate.Infrastructure.csproj API/src/RadiBoilerplate.Infrastructure/
COPY API/src/RadiBoilerplate.BackgroundJobs/RadiBoilerplate.BackgroundJobs.csproj API/src/RadiBoilerplate.BackgroundJobs/
COPY API/src/RadiBoilerplate.Api/RadiBoilerplate.Api.csproj API/src/RadiBoilerplate.Api/

RUN dotnet restore API/src/RadiBoilerplate.Api/RadiBoilerplate.Api.csproj

# Copy source and SQL baseline/migrations referenced by Api.csproj
COPY API/ API/
COPY db/ db/

RUN dotnet publish API/src/RadiBoilerplate.Api/RadiBoilerplate.Api.csproj \
    -c Release \
    -o /app/publish \
    --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

RUN groupadd --system appgroup && useradd --system --gid appgroup appuser
COPY --from=build --chown=appuser:appgroup /app/publish .
USER appuser

ENV ASPNETCORE_URLS=http://0.0.0.0:8080
EXPOSE 8080

ENTRYPOINT ["dotnet", "RadiBoilerplate.Api.dll"]
