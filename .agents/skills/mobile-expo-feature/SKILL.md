---
name: mobile-expo-feature
description: Add a new Expo Router screen, API service, and EN/AR translations in Mobile/ following RTL and Jest guardrail rules.
---

# Mobile Expo Feature Runbook (`Mobile/`)

1. **API Service (`Mobile/lib/services/<entity>.service.ts`)**:
   - Use `apiFetch<T>` / `callApi<T>` from `@/lib/api/http`.
   - Send `Idempotency-Key: createIdempotencyKey()` on mutating `POST` requests.
2. **Translations (`Mobile/lib/i18n/en.ts` & `ar.ts`)**:
   - Add identical keys to both `en.ts` and `ar.ts` (enforced by `translations.test.ts`).
3. **RTL Rules (`__tests__/app-wide-i18n-rtl.test.ts`)**:
   - **Never** use `flexDirection: 'row-reverse'`.
   - Use `rtlText(isRTL)` on `<Text>` elements.
4. **Screens**:
   - Add routes under `Mobile/app/(tabs)/` or `Mobile/app/(admin)/`.
   - Wrap with `SafeAreaView` and `KeyboardSafeView` for forms.
5. **Verify**:
   - Run `npm run typecheck && npm test` inside `Mobile/`.
