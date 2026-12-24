import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const getMock = vi.fn();
const putMock = vi.fn();

vi.mock("@/lib/api/http-client", () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: (...args: unknown[]) => putMock(...args),
    delete: vi.fn(),
  },
  authHttpClient: {
    get: (...args: unknown[]) => getMock(...args),
    post: vi.fn(),
  },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

import { CompleteProfileForm } from "@/features/auth/components/complete-profile-form";
import { EditProfileForm } from "@/features/auth/components/edit-profile-form";
import { AppError } from "@/lib/errors/app-error";
import { ar } from "@/lib/i18n";

const individual = {
  id: "u-1",
  fullName: "Ahmed Ali",
  email: "a@b.eg",
  roles: ["User"],
  phoneNumber: "+201012345678",
  isPhoneVerified: true,
  accountType: "Individual",
};
const merchant = {
  ...individual,
  accountType: "Merchant",
  showroomName: "Ali Store",
};

async function mount(user: object, node = <EditProfileForm />) {
  getMock.mockResolvedValue({ user });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
  await screen.findByDisplayValue("Ahmed Ali");
}

const setPhone = (value: string) =>
  fireEvent.change(screen.getByLabelText(ar["auth.phone"]), {
    target: { value },
  });
const save = () =>
  fireEvent.click(screen.getByRole("button", { name: ar["common.save"] }));

describe("edit profile", () => {
  beforeEach(() => {
    getMock.mockReset();
    putMock.mockReset();
  });

  it("warns only when the verified number really changes", async () => {
    await mount(individual);
    const warning = () => screen.queryByText(ar["profile.phoneChangeWarning"]);

    setPhone("01012345678");
    expect(warning()).not.toBeInTheDocument();
    setPhone("01112345678");
    expect(warning()).toBeInTheDocument();
  });

  it("offers WhatsApp verification after saving a new number", async () => {
    const updated = {
      ...individual,
      phoneNumber: "+201112345678",
      isPhoneVerified: false,
    };
    putMock.mockResolvedValue(updated);
    await mount(
      individual,
      <EditProfileForm
        renderPhoneVerification={({ phoneNumber }) => <p>otp {phoneNumber}</p>}
      />
    );
    getMock.mockResolvedValue({ user: updated });
    setPhone("01112345678");
    save();

    fireEvent.click(
      await screen.findByRole("button", {
        name: ar["account.verifyPhoneBtn"],
      })
    );
    expect(screen.getByText("otp +201112345678")).toBeInTheDocument();
  });

  it("asks before becoming a merchant", async () => {
    putMock.mockResolvedValue(merchant);
    await mount(individual);
    fireEvent.click(
      screen.getByRole("button", { name: ar["profile.becomeMerchant"] })
    );
    fireEvent.change(screen.getByLabelText(ar["auth.showroomName"]), {
      target: { value: "Ali Store" },
    });
    save();

    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    expect(putMock).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: ar["accountSwitch.confirm"] })
    );
    await waitFor(() =>
      expect(putMock).toHaveBeenCalledWith(
        "/auth/profile",
        expect.objectContaining({ accountType: "Merchant" })
      )
    );
  });

  it("never downgrades a merchant", async () => {
    putMock.mockResolvedValue(merchant);
    await mount(merchant);
    expect(
      screen.queryByRole("button", { name: ar["profile.stayIndividual"] })
    ).not.toBeInTheDocument();
    save();

    await waitFor(() =>
      expect(putMock).toHaveBeenCalledWith(
        "/auth/profile",
        expect.objectContaining({
          accountType: "Merchant",
          showroomName: "Ali Store",
        })
      )
    );
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("shows a taken number on the phone field", async () => {
    putMock.mockRejectedValue(
      new AppError({
        message: "taken",
        code: "CONFLICT",
        apiCode: "PHONE_ALREADY_IN_USE",
        status: 409,
      })
    );
    await mount(individual);
    setPhone("01112345678");
    save();

    expect(
      await screen.findByText(ar["err.phoneAlreadyInUse"])
    ).toBeInTheDocument();
  });

  it("does not let a merchant pick Individual on complete-profile", async () => {
    await mount(merchant, <CompleteProfileForm />);

    expect(
      screen.getByRole("button", { name: ar["auth.individual"] })
    ).toBeDisabled();
  });
});
