# **Jadded Web & Admin Portal** (`Web/`)

Next.js 16 (App Router) + React 19 + TypeScript (strict) + Tailwind CSS v4 + shadcn/ui + TanStack Query + Zustand + React Hook Form + Zod.

## Key Capabilities
- **Brand & RTL-First Design:** Arabic (`ar`, `dir="rtl"`) default with English (`en`, `dir="ltr"`) toggle; `IBM Plex Sans Arabic` + `Inter`; Emerald Teal (`#0D9488`), Midnight Slate (`#0F172A`), and Warm Amber (`#F59E0B`) tokens in `src/config/brand.ts` and `src/app/globals.css`.
- **BFF Auth & Proxy:** Tokens stored strictly in `HttpOnly` cookies via `/api/auth/[action]` and forwarded by `/api/proxy/[...path]` with transparent silent refresh on `401`.
- **Single-App Admin Portal (`/admin/*`):** Protected by `src/proxy.ts` + Server Component role checks + `.NET` `[Authorize(Roles = "Admin")]` endpoints, powered by the shared `<DataTable<TData> />` component.

## Local Development & Quality Gates
```bash
cp .env.example .env.local
pnpm install
pnpm dev
```

Run before every commit/PR:
```bash
pnpm typecheck && pnpm lint && pnpm test && pnpm build
```
