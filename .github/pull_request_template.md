## Summary
<!-- Describe what changed and why -->

## Verification
- [ ] API: `dotnet build API/RadiBoilerplate.slnx` (0 warnings) & `dotnet test API/RadiBoilerplate.slnx --no-build`
- [ ] Web: `pnpm typecheck && pnpm lint && pnpm test && pnpm build`
- [ ] Mobile: `npm run typecheck && npm test`

## Production Approval Gate
- [ ] **Manual Human Approval Required:** PRs targeting `Production` MUST be manually reviewed and merged by `@i-radi` in the GitHub UI. No AI agent or automation may auto-approve or auto-merge this PR.
