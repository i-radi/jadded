import type { WebLang } from "@/lib/i18n";
import type {
  LaunchPromo,
  MySubscription,
  PendingSubscription,
  SubscriptionPlan,
} from "@/features/subscriptions/types";

export const STARTER_PLAN_CODE = "starter";
export const PROOF_MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
export const PROOF_ACCEPTED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

/** How long `/subscription/callback` keeps polling before showing "still processing". */
export const CALLBACK_POLL_INTERVAL_MS = 3_000;
export const CALLBACK_POLL_TIMEOUT_MS = 60_000;

export function getPlanName(
  plan: { nameAr: string; nameEn: string },
  lang: WebLang
): string {
  return lang === "ar" ? plan.nameAr : plan.nameEn;
}

/** A plan can be bought when it is not the free starter plan and has a price. */
export function isPlanPurchasable(
  plan: Pick<SubscriptionPlan, "code" | "monthlyPriceEgp">
): boolean {
  return plan.code !== STARTER_PLAN_CODE && plan.monthlyPriceEgp > 0;
}

/** Launch promo applies while enabled and its end date (if any) is in the future. */
export function isLaunchPromoActive(
  promo: LaunchPromo | null | undefined,
  now: Date = new Date()
): boolean {
  if (!promo?.enabled || !promo.planCode) return false;
  if (!promo.endsAt) return true;
  const endsAt = Date.parse(promo.endsAt);
  return Number.isNaN(endsAt) ? true : endsAt > now.getTime();
}

export function isPromoPlan(
  plan: Pick<SubscriptionPlan, "code">,
  promo: LaunchPromo | null | undefined,
  now: Date = new Date()
): boolean {
  return isLaunchPromoActive(promo, now) && promo?.planCode === plan.code;
}

export function formatEgp(amount: number, lang: WebLang): string {
  return amount.toLocaleString(lang === "ar" ? "ar-EG" : "en-US", {
    maximumFractionDigits: 2,
  });
}

export function formatDate(
  iso: string | null | undefined,
  lang: WebLang
): string {
  if (!iso) return "";
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "";
  return new Date(time).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/** Percentage (0–100) of the listing quota in use; `null` when unlimited. */
export function getQuotaPercent(
  usedSlots: number,
  maxSlots: number | null
): number | null {
  if (maxSlots === null) return null;
  if (maxSlots <= 0) return 100;
  return Math.min(100, Math.max(0, Math.round((usedSlots / maxSlots) * 100)));
}

export type PendingKind = "manualPending" | "manualRejected" | "online";

/** Classifies the `pending` block of `GET /subscriptions/me`. */
export function getPendingKind(
  pending: PendingSubscription | null | undefined
): PendingKind | null {
  if (!pending) return null;
  if (pending.manualProofStatus === "Rejected") return "manualRejected";
  if (pending.manualProofStatus === "Pending") return "manualPending";
  return "online";
}

export function hasProofUnderReview(
  subscription: Pick<MySubscription, "pending"> | null | undefined
): boolean {
  return getPendingKind(subscription?.pending) === "manualPending";
}

export function isFeaturedNow(
  item: { isFeatured: boolean; featuredUntil: string | null },
  now: Date = new Date()
): boolean {
  if (!item.isFeatured || !item.featuredUntil) return false;
  const until = Date.parse(item.featuredUntil);
  return !Number.isNaN(until) && until > now.getTime();
}

export type CallbackPhase =
  | "missing"
  | "checking"
  | "success"
  | "failed"
  | "timeout";

/**
 * State machine for `/subscription/callback`:
 * Active -> success; Cancelled/Expired -> failed; otherwise keep checking
 * until the timeout elapses.
 */
export function getCallbackPhase(input: {
  subscriptionId: string | null | undefined;
  status: string | null | undefined;
  notFound: boolean;
  timedOut: boolean;
}): CallbackPhase {
  if (!input.subscriptionId || input.notFound) return "missing";
  if (input.status === "Active") return "success";
  if (input.status === "Cancelled" || input.status === "Expired") {
    return "failed";
  }
  return input.timedOut ? "timeout" : "checking";
}

export function shouldPollSubscription(phase: CallbackPhase): boolean {
  return phase === "checking";
}

/** Client-side validation of a proof screenshot before upload. */
export function validateProofFile(file: {
  type: string;
  size: number;
}): "invalidType" | "tooLarge" | null {
  if (!(PROOF_ACCEPTED_MIME_TYPES as readonly string[]).includes(file.type)) {
    return "invalidType";
  }
  if (file.size > PROOF_MAX_FILE_SIZE_BYTES) return "tooLarge";
  return null;
}

/** Internal path the login page returns to so the chosen plan re-opens. */
export function buildPricingReturnPath(planCode: string): string {
  return `/pricing?plan=${encodeURIComponent(planCode)}`;
}

export function buildPricingLoginUrl(planCode: string): string {
  return `/login?redirect=${encodeURIComponent(buildPricingReturnPath(planCode))}`;
}
