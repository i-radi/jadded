import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const postMock = vi.fn();

vi.mock("@/lib/api/http-client", () => ({
  apiClient: { post: (...args: unknown[]) => postMock(...args) },
}));
vi.mock("@/config/env", () => ({ env: { NEXT_PUBLIC_DEMO_MODE: false } }));

import { adminUsersApi } from "@/features/admin-users/api/admin-users-api";
import { DeleteUserAccountModal } from "@/features/admin-users/components/admin-user-limit-modals";
import type { AdminUser } from "@/features/admin-users/types";
import { ar } from "@/lib/i18n";

const user = { id: "u-1", fullName: "Ahmed", email: "a@b.eg" } as AdminUser;

describe("admin delete account on request (R57)", () => {
  it("posts the reason", async () => {
    await adminUsersApi.deleteAccount("u-1", "Asked by email");

    expect(postMock).toHaveBeenCalledWith("/admin/users/u-1/delete-account", {
      reason: "Asked by email",
    });
  });

  it("needs a reason of at least 5 characters", async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    render(
      <DeleteUserAccountModal
        user={user}
        isPending={false}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />
    );
    const submit = () =>
      fireEvent.click(
        screen.getByRole("button", {
          name: ar["adminUsers.deleteAccountConfirm"],
        })
      );
    const reason = screen.getByLabelText(ar["adminUsers.reasonLabel"]);

    fireEvent.change(reason, { target: { value: "no" } });
    submit();
    expect(
      await screen.findByText(ar["adminUsers.reasonRange300"])
    ).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.change(reason, { target: { value: "Asked by email" } });
    submit();
    await waitFor(() =>
      expect(onConfirm).toHaveBeenCalledWith("Asked by email")
    );
  });
});
