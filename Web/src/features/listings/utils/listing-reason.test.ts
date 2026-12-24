import { describe, expect, it } from "vitest";
import { getListingReason } from "@/features/listings/utils/listing-reason";

const rejected = { status: "Rejected", moderationNote: "note" } as const;

describe("getListingReason", () => {
  it("shows the note and resubmit hint for moderation", () => {
    expect(
      getListingReason({ ...rejected, rejectionSource: "moderation", canResubmit: true })
    ).toMatchObject({ note: "note", nextKey: "listings.reasonModerationNext" });
  });

  it.each([
    ["takedown", "listings.reasonTakedownTitle", "note"],
    ["reports", "listings.reasonReportsTitle", "note"],
    ["ban", "listings.reasonBanTitle", null],
  ] as const)("marks %s as final", (rejectionSource, titleKey, note) => {
    expect(getListingReason({ ...rejected, rejectionSource })).toMatchObject({
      titleKey,
      note,
      nextKey: "listings.reasonFinal",
    });
  });

  it("falls back on canResubmit when the source is missing", () => {
    expect(getListingReason({ ...rejected, canResubmit: true })?.titleKey).toBe(
      "listings.reasonModerationTitle"
    );
    expect(getListingReason({ ...rejected, canResubmit: false })).toMatchObject({
      titleKey: "listings.reasonRejectedTitle",
      note: null,
    });
  });

  it("explains a suspension, keeps revision notes and ignores other statuses", () => {
    expect(getListingReason({ status: "SuspendedByReports" })?.titleKey).toBe(
      "listings.reasonSuspended"
    );
    expect(
      getListingReason({ status: "NeedsRevision", moderationNote: "fix" })?.note
    ).toBe("fix");
    expect(getListingReason({ status: "Approved", moderationNote: "old" })).toBeNull();
  });
});
