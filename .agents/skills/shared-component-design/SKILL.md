---
name: shared-component-design
description: >-
  Use this skill when building, refactoring, or promoting UI components in
  frontend/src/components/ui/ or frontend/src/components/shared/. Enforces
  shadcn/ui conventions, Tailwind CSS v4 @theme tokens, RTL logical properties,
  compound component patterns, and accessibility.
---

# Shared Component Design (Tailwind CSS v4 + shadcn/ui + RTL)

## 1. Where Should a Component Live? (Rule of 3)

| Scope | Folder | Examples |
| :--- | :--- | :--- |
| Used in **1 feature** | `src/features/<name>/components/` | `LoginForm`, `ProductCard` |
| **Primitive UI** (design system) | `src/components/ui/` | `Button`, `Input`, `Card`, `Badge`, `Alert`, `Dialog` |
| **Shared composite** (reused across 2–3+ features, domain-agnostic) | `src/components/shared/` | `PageHeader`, `ErrorState`, `EmptyState`, `LoadingSkeleton`, `DirectionToggle` |

Never import feature-specific types or hooks into `src/components/`.

## 2. Tailwind CSS v4 & Semantic Tokens

- All theme tokens live in `src/app/globals.css` inside `@theme inline` and `:root` / `.dark`.
- Always use semantic classes: `bg-background`, `text-foreground`, `bg-card`, `bg-primary`, `text-primary-foreground`, `bg-muted`, `text-muted-foreground`, `border-border`, `text-destructive`.
- **Never** hardcode hex colors (`#123456`) or raw palette colors (`bg-blue-600`) when a semantic token exists.
- Merge classes with `cn()` from `@/lib/utils/cn` and define variants with `cva` (`class-variance-authority`).

## 3. RTL-First Logical Properties (Mandatory)

Every component must work identically in `dir="ltr"` (English) and `dir="rtl"` (Arabic):
- Margin: `ms-*` / `me-*` (NOT `ml-*` / `mr-*`)
- Padding: `ps-*` / `pe-*` (NOT `pl-*` / `pr-*`)
- Positioning: `start-*` / `end-*` (NOT `left-*` / `right-*`)
- Text alignment: `text-start` / `text-end` (NOT `text-left` / `text-right`)
- Borders & radius: `border-s`, `border-e`, `rounded-s-*`, `rounded-e-*`
- Directional icons (arrows, chevrons, back buttons): add `rtl:rotate-180`.

## 4. Composition & Accessibility

- Prefer **compound components** (`Card`, `CardHeader`, `CardTitle`, `CardContent`, `CardFooter`) over prop explosion (`hasHeader`, `showFooter`, `headerTitle`).
- Forward `className` and native HTML props (`ComponentProps<"button">`).
- Ensure every interactive element has a visible focus ring (`focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`), proper `<label htmlFor>`, and `aria-invalid` / `aria-describedby` on form errors.
