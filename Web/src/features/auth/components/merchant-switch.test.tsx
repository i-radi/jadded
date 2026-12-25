import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mutate = vi.fn();
let accountType: "Individual" | "Merchant" = "Individual";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/features/auth/hooks/use-auth", () => {
  // Stable per account type: the form copies it in an effect.
  const base = { fullName: "Mona Ali", phoneNumber: "01012345678", showroomName: "Mona Store" };
  const users = {
    Individual: { ...base, accountType: "Individual" },
    Merchant: { ...base, accountType: "Merchant" },
  };
  return {
    useCurrentUser: () => ({ data: users[accountType] }),
    useUpdateProfile: () => ({ mutate, isPending: false }),
  };
});

import { CompleteProfileForm } from "@/features/auth/components/complete-profile-form";
import { ar } from "@/lib/i18n";

const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

describe("switching to a merchant account", () => {
  afterEach(() => {
    cleanup();
    mutate.mockReset();
    accountType = "Individual";
  });

  it("saves only after the individual confirms the four warnings", async () => {
    render(<CompleteProfileForm />);
    click(ar["auth.merchant"]);
    click(ar["auth.completeProfileBtn"]);

    await screen.findByRole("alertdialog");
    for (const key of ["warnBadge", "warnLimit", "warnRanking", "warnOneWay"] as const) {
      expect(screen.getByText(ar[`accountSwitch.${key}`])).toBeTruthy();
    }
    expect(mutate).not.toHaveBeenCalled();

    click(ar["accountSwitch.confirm"]);
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate.mock.calls[0]?.[0]).toMatchObject({ accountType: "Merchant" });
  });

  it("saves nothing when the individual cancels", async () => {
    render(<CompleteProfileForm />);
    click(ar["auth.merchant"]);
    click(ar["auth.completeProfileBtn"]);
    await screen.findByRole("alertdialog");

    click(ar["account.cancel"]);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(mutate).not.toHaveBeenCalled();
  });

  it("does not ask an existing merchant", async () => {
    accountType = "Merchant";
    render(<CompleteProfileForm />);
    click(ar["auth.completeProfileBtn"]);

    await waitFor(() => expect(mutate).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
});
