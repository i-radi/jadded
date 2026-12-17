# Mobile Architecture & Rules (`Mobile/`)

Stack: **Expo v54** · **Expo Router v6** · **React Native 0.81** · **TypeScript** · **Jest**.

## Mandatory Rules (Enforced by Jest Guardrails)
1. **i18n Parity (`lib/i18n/translations.test.ts`):** Every key in `lib/i18n/en.ts` MUST exist in `lib/i18n/ar.ts`.
2. **RTL Safety (`__tests__/app-wide-i18n-rtl.test.ts`):** **Never** use `flexDirection: 'row-reverse'`. Use `rtlText(isRTL)` for text alignment.
3. **Auth & Tokens:** Tokens are stored in `SecureStore` (native) / `AsyncStorage` (web) via `lib/api/session.ts` and refreshed single-flight in `lib/api/http.ts`.
4. **EAS Quota:** Never auto-build EAS on regular pushes; builds run only via `workflow_dispatch` or `mobile-v*` tags.
5. **Verify:** Run `npm run typecheck && npm test` inside `Mobile/`.
