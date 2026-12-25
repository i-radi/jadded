import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const env = vi.hoisted(() => ({}) as Record<string, string | undefined>);
vi.mock("@/config/env", () => ({ env }));
vi.mock("next/root-params", () => ({ lang: async () => "ar" }));

import { LegalArticle } from "@/components/shared/legal-page";
import { ar, en } from "@/lib/i18n";

describe("legal page template", () => {
  it.each([
    ["ar", ar],
    ["en", en],
  ] as const)("shows the draft notice and date in %s", (lang, dict) => {
    render(<LegalArticle slug="terms" lang={lang} />);

    expect(screen.getByText(dict["legal.draftNotice"])).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/2026-12-25/)).toBeInTheDocument();
  });

  it("hides unset support channels and shows set ones", () => {
    const { unmount, container } = render(
      <LegalArticle slug="contact" lang="en" />
    );
    expect(container.querySelector("a")).toBeNull();
    expect(screen.getByText(en["legal.supportPending"])).toBeInTheDocument();
    unmount();

    env.NEXT_PUBLIC_SUPPORT_EMAIL = "help@example.com";
    env.NEXT_PUBLIC_SUPPORT_WHATSAPP = "+20 100 000 0000";
    render(<LegalArticle slug="contact" lang="en" />);

    expect(screen.getByText("help@example.com")).toHaveAttribute(
      "href",
      "mailto:help@example.com"
    );
    expect(screen.getByText("+20 100 000 0000")).toHaveAttribute(
      "href",
      "https://wa.me/201000000000"
    );
  });
});
