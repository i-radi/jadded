export const AUDIT_ENTITY_TYPES = [
  "user",
  "listing",
  "category",
  "district",
  "governorate",
  "payment-proof",
  "subscription",
  "subscription-plan",
  "app-settings",
] as const;

export interface AuditFilters {
  actor: string;
  /** Comma-separated action names. */
  action: string;
  entityType: string;
  entityId: string;
  /** `yyyy-MM-dd`, Cairo days, inclusive. */
  from: string;
  to: string;
}
