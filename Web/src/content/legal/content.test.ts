import { describe, expect, it } from "vitest";
import { LEGAL_DOCUMENTS, LEGAL_PAGES } from "@/content/legal";
import { LEGAL_IS_DRAFT, LEGAL_VERSION } from "@/content/legal/meta";

describe("legal content", () => {
  it.each(LEGAL_PAGES)("%s has the same sections in both languages", (slug) => {
    const { ar, en } = LEGAL_DOCUMENTS[slug];

    expect(ar.sections.map((s) => s.id)).toEqual(en.sections.map((s) => s.id));
    for (const [index, section] of en.sections.entries()) {
      const other = ar.sections[index]!;
      expect(other.bullets?.length).toBe(section.bullets?.length);
      expect(other.paragraphs?.length).toBe(section.paragraphs?.length);
    }
  });

  it("is a draft with a dated version and claims no legal review", () => {
    expect(LEGAL_IS_DRAFT).toBe(true);
    expect(LEGAL_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(JSON.stringify(LEGAL_DOCUMENTS)).not.toMatch(
      /reviewed by|راجعه محام/i
    );
  });

  it("names the processors the privacy page must list", () => {
    const text = JSON.stringify(LEGAL_DOCUMENTS.privacy);
    for (const name of ["Neon", "Cloudflare R2", "WhatsApp", "Expo", "Sentry"]) {
      expect(text).toContain(name);
    }
    expect(text).not.toMatch(/Twilio|OpenRouter/);
  });
});
