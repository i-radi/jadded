export { isPrivatePath, isTrackingConfigured } from "@/lib/analytics/config";
export {
  arePrivacyChoicesOpen,
  openPrivacyChoices,
  readConsent,
  saveConsent,
  subscribeConsent,
  type ConsentChoice,
} from "@/lib/analytics/consent";
export {
  captureAttribution,
  getAttribution,
  type Attribution,
} from "@/lib/analytics/attribution";
export { toolsLoaded, withdrawTools } from "@/lib/analytics/tools";
export { track, type AnalyticsEvent } from "@/lib/analytics/track";
