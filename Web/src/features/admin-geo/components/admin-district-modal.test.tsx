import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AdminDistrictModal } from "@/features/admin-geo/components/admin-district-modal";
import { AppError } from "@/lib/errors/app-error";
import { createTranslator } from "@/lib/i18n";

const t = createTranslator("ar");

function setup(onSubmitPayload = vi.fn().mockResolvedValue(undefined)) {
  const onClose = vi.fn();
  render(
    <AdminDistrictModal
      defaultDisplayOrder={11}
      isPending={false}
      onClose={onClose}
      onSubmitPayload={onSubmitPayload}
    />
  );
  return { onClose, onSubmitPayload };
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function fill() {
  type(t("adminGeo.nameArLabel"), "حي جديد");
  type(t("adminGeo.nameEnLabel"), "New Quarter");
  type(t("adminGeo.latitudeLabel"), "30.9");
  type(t("adminGeo.longitudeLabel"), "29.5");
}

const submit = () =>
  fireEvent.click(screen.getByRole("button", { name: t("adminGeo.saveBtn") }));

describe("AdminDistrictModal", () => {
  beforeEach(() => {
    document.documentElement.dir = "rtl";
  });

  it("suggests the slug until the admin edits it, then submits numbers", async () => {
    const { onClose, onSubmitPayload } = setup();
    fill();
    const slug = screen.getByLabelText(t("adminGeo.slugLabel"));
    expect(slug).toHaveValue("new-quarter");

    type(t("adminGeo.slugLabel"), "my-slug");
    type(t("adminGeo.nameEnLabel"), "Renamed Quarter");
    expect(slug).toHaveValue("my-slug");

    submit();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onSubmitPayload).toHaveBeenCalledWith({
      nameAr: "حي جديد",
      nameEn: "Renamed Quarter",
      slug: "my-slug",
      latitude: 30.9,
      longitude: 29.5,
      displayOrder: 11,
      isActive: true,
    });
  });

  it("shows the duplicate slug error under the slug field and stays open", async () => {
    const { onClose } = setup(
      vi.fn().mockRejectedValue(
        new AppError({
          message: "raw",
          code: "CONFLICT",
          apiCode: "DISTRICT_SLUG_DUPLICATE",
          status: 409,
        })
      )
    );
    fill();
    submit();

    expect(
      await screen.findByText(t("err.districtSlugDuplicate"))
    ).toHaveAttribute("id", "district-slug-error");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("shows server field errors under their inputs", async () => {
    setup(
      vi.fn().mockRejectedValue(
        new AppError({
          message: "Validation failed.",
          code: "VALIDATION_ERROR",
          status: 422,
          fieldErrors: { nameAr: ["Server says no."] },
        })
      )
    );
    fill();
    submit();

    expect(await screen.findByText("Server says no.")).toHaveAttribute(
      "id",
      "district-nameAr-error"
    );
  });

  it("blocks coordinates outside Egypt before calling the API", async () => {
    const { onSubmitPayload } = setup();
    fill();
    type(t("adminGeo.latitudeLabel"), "48.8");
    submit();

    expect(
      await screen.findByText(t("err.districtCoordinatesInvalid"))
    ).toBeInTheDocument();
    expect(onSubmitPayload).not.toHaveBeenCalled();
  });
});
