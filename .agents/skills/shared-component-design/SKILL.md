---
name: shared-component-design
description: >-
  Use this skill when building, refactoring, or promoting UI components in
  frontend/src/components/ui/ or frontend/src/components/shared/. Enforces
  shadcn/ui conventions, Tailwind CSS v4 @theme tokens, brand.ts white-labeling,
  Dark/Light mode, RTL logical properties, compound component patterns, and DataTable reuse.
---

# Shared Component Design (Tailwind CSS v4 + shadcn/ui + RTL + White-Labeling)

## 1. Where Should a Component Live? (Rule of 3)

| Scope | Folder | Examples |
| :--- | :--- | :--- |
| Used in **1 feature** | `src/features/<name>/components/` | `LoginForm`, `ProductCard` |
| **Primitive UI** (design system) | `src/components/ui/` | `Button`, `Input`, `Select`, `Checkbox`, `Table`, `Card`, `Badge`, `Alert` |
| **Shared composite** (reused across 2–3+ features, domain-agnostic) | `src/components/shared/` | `DataTable`, `ErrorState`, `EmptyState`, `ThemeToggle`, `DirectionToggle`, `EnvironmentBadge` |

Never import feature-specific types or hooks into `src/components/`.

## 2. Single-Place Branding & Tailwind CSS v4 Semantic Tokens

- **Visual Identity Config**: Keep brand name, logo path, default locale/currency, and footer navigation in `src/config/brand.ts`.
- **Theme Tokens**: All color and radius tokens live in `src/app/globals.css` inside `@theme inline`, `:root`, and `.dark`.
- Always use semantic classes: `bg-background`, `text-foreground`, `bg-card`, `bg-primary`, `text-primary-foreground`, `bg-muted`, `text-muted-foreground`, `border-border`, `text-destructive`, `text-success`, `text-warning`, `text-info`.
- **Never** hardcode hex colors (`#123456`) or raw palette colors (`bg-blue-600`) when a semantic token exists.
- Merge classes with `cn()` from `@/lib/utils/cn` and define variants with `cva` (`class-variance-authority`).
- **Dark Mode**: Controlled via `useUiStore((s) => s.theme)` and `<ThemeToggle />`, toggling `.dark` on `<html>`.

## 3. RTL-First Logical Properties & Arabic Typography (Mandatory)

Every component must work identically in `dir="ltr"` (English) and `dir="rtl"` (Arabic). When `dir="rtl"` is active, `Cairo` is applied automatically via `:root[dir="rtl"] body` in `globals.css`.
- Margin: `ms-*` / `me-*` (NOT `ml-*` / `mr-*`)
- Padding: `ps-*` / `pe-*` (NOT `pl-*` / `pr-*`)
- Positioning: `start-*` / `end-*` (NOT `left-*` / `right-*`)
- Text alignment: `text-start` / `text-end` (NOT `text-left` / `text-right`)
- Borders & radius: `border-s`, `border-e`, `rounded-s-*`, `rounded-e-*`
- Directional icons (arrows, chevrons, back buttons): add `rtl:rotate-180`.

## 4. Tables, Composition & Accessibility

- For any tabular view, always reuse **`<DataTable<TData, TValue> />`** (`@/components/shared/data-table`) — see `.agents/skills/data-table/SKILL.md`.
- Prefer **compound components** (`Card`, `CardHeader`, `CardTitle`, `CardContent`, `CardFooter`) over prop explosion.
- Forward `className` and native HTML props (`ComponentProps<"button">`).
- Ensure every interactive element has a visible focus ring (`focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`), proper `<label htmlFor>`, and `aria-invalid` / `aria-describedby` on form errors.
