import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TakedownDialog } from "@/components/shared/takedown-dialog";
import { AppError } from "@/lib/errors/app-error";
import { ar } from "@/lib/i18n";

function open(onConfirm: (reason: string) => Promise<unknown>) {
  const onClose = vi.fn();
  render(
    <TakedownDialog
      listingTitle="Fridge"
      isPending={false}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  );
  return onClose;
}

function submit(reason: string) {
  fireEvent.change(screen.getByLabelText(ar["takedown.reasonLabel"]), {
    target: { value: reason },
  });
  fireEvent.click(screen.getByRole("button", { name: ar["takedown.confirm"] }));
}

describe("TakedownDialog", () => {
  afterEach(cleanup);

  it("warns that it is final and needs a reason of 5 characters", () => {
    const onConfirm = vi.fn();
    open(onConfirm);
    expect(screen.getByText(ar["takedown.finalWarning"])).toBeTruthy();

    submit("  abc ");
    expect(screen.getByText(ar["takedown.reasonLength"])).toBeTruthy();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("sends the trimmed reason and closes", async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const onClose = open(onConfirm);
    submit("  Stolen photos  ");

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onConfirm).toHaveBeenCalledWith("Stolen photos");
  });

  it("stays open and explains a refusal", async () => {
    const onClose = open(() =>
      Promise.reject(
        new AppError({
          message: "raw",
          code: "CONFLICT",
          apiCode: "LISTING_NOT_TAKEDOWNABLE",
          status: 409,
        })
      )
    );
    submit("Stolen photos");

    expect(await screen.findByText(ar["err.listingNotTakedownable"])).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });
});
