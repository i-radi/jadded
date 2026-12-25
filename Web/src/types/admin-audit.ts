/** One audit row (STORY-057), used by the audit log and the listing history. */
export interface AdminAuditEntry {
  id: string;
  createdAt: string;
  actorId: string;
  /** Null when the account was deleted, or for the system actor. */
  actorName: string | null;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string;
  details: string | null;
  oldValue: string | null;
  newValue: string | null;
  reason: string | null;
}

export const SYSTEM_ACTOR_ID = "00000000-0000-0000-0000-000000000000";
