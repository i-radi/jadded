import { describe, expect, it, vi } from "vitest";

vi.mock("@/config/env", () => ({ env: { NEXT_PUBLIC_DEMO_MODE: false } }));

import { toAuditQuery } from "@/features/admin-audit/api/admin-audit-api";
import { SYSTEM_ACTOR_ID } from "@/types/admin-audit";

const params = { page: 2, pageSize: 20, filters: [] };
const none = {
  actor: "",
  action: "",
  entityType: "",
  entityId: "",
  from: "",
  to: "",
};

describe("audit query", () => {
  it("sends only the chosen filters, newest first by default", () => {
    const query = toAuditQuery(params, {
      ...none,
      action: "CSV_EXPORTED,ALERT_SETTINGS_UPDATED",
      from: "2026-12-01",
    });

    expect(query).toMatchObject({
      page: 2,
      action: "CSV_EXPORTED,ALERT_SETTINGS_UPDATED",
      from: "2026-12-01",
      sortDir: "desc",
    });
    expect(query.actor).toBeUndefined();
    expect(query.to).toBeUndefined();
  });

  it('turns "system" into the zero id', () => {
    expect(toAuditQuery(params, { ...none, actor: " System " }).actor).toBe(
      SYSTEM_ACTOR_ID
    );
  });
});
