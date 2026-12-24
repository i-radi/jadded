import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const postMock = vi.fn();

vi.mock("@/lib/api/http-client", () => ({
  apiClient: {
    get: vi.fn(),
    post: (...args: unknown[]) => postMock(...args),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));
vi.mock("@/config/env", () => ({ env: { NEXT_PUBLIC_DEMO_MODE: false } }));

import { adminUsersApi } from "@/features/admin-users/api/admin-users-api";
import {
  ClearPhoneModal,
  MakeMerchantModal,
} from "@/features/admin-users/components/admin-user-limit-modals";
import type { AdminUser } from "@/features/admin-users/types";
import { ar } from "@/lib/i18n";

const user = { id: "u-1", fullName: "Ahmed", email: "a@b.eg" } as AdminUser;

describe("admin phone and merchant actions", () => {
  it("posts verify and clear with the reason", async () => {
    await adminUsersApi.verifyPhone("u-1", "Called the owner");
    await adminUsersApi.clearPhone("u-1", "Number reclaimed");

    expect(postMock.mock.calls).toEqual([
      ["/admin/users/u-1/verify-phone", { reason: "Called the owner" }],
      ["/admin/users/u-1/clear-phone", { reason: "Number reclaimed" }],
    ]);
  });

  it("requires a reason of at least 5 characters", async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    render(
      <ClearPhoneModal
        user={user}
        isPending={false}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />
    );
    const submit = () =>
      fireEvent.click(
        screen.getByRole("button", { name: ar["adminUsers.clearPhoneAction"] })
      );
    const reason = screen.getByLabelText(ar["adminUsers.reasonLabel"]);

    fireEvent.change(reason, { target: { value: "abc" } });
    submit();
    expect(
      await screen.findByText(ar["adminUsers.reasonRange300"])
    ).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.change(reason, { target: { value: "Reclaimed" } });
    submit();
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith("Reclaimed"));
  });

  it("makes a merchant only after confirmation", async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(
      <MakeMerchantModal
        user={user}
        isPending={false}
        onClose={onClose}
        onConfirm={onConfirm}
      />
    );
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", {
        name: ar["adminUsers.makeMerchantConfirm"],
      })
    );

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
