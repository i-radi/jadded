import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { UserAvatar } from "@/components/shared/user-avatar";

describe("UserAvatar", () => {
  it("shows the photo, routing API-relative URLs through the BFF proxy", () => {
    const { container } = render(
      <UserAvatar name="Ahmed Ali" avatarUrl="/api/auth/avatars/abc/pic.webp" />
    );

    expect(screen.getByRole("img", { name: "Ahmed Ali" })).toBeInTheDocument();
    expect(container.querySelector("img")).toHaveAttribute(
      "src",
      "/api/proxy/auth/avatars/abc/pic.webp"
    );
    expect(screen.queryByText("AA")).not.toBeInTheDocument();
  });

  it("keeps absolute (public storage) URLs untouched", () => {
    const { container } = render(
      <UserAvatar name="Ahmed Ali" avatarUrl="https://cdn.jadded.eg/avatars/a.png" />
    );

    expect(container.querySelector("img")).toHaveAttribute(
      "src",
      "https://cdn.jadded.eg/avatars/a.png"
    );
  });

  it("falls back to initials when there is no photo", () => {
    const { container } = render(<UserAvatar name="Ahmed Ali" avatarUrl={null} />);

    expect(screen.getByRole("img", { name: "Ahmed Ali" })).toHaveTextContent("AA");
    expect(container.querySelector("img")).toBeNull();
  });

  it("falls back to initials for an unsafe URL or a photo that fails to load", () => {
    const unsafe = render(
      <UserAvatar name="Sara Nabil" avatarUrl="javascript:alert(1)" />
    );
    expect(unsafe.container.querySelector("img")).toBeNull();
    expect(unsafe.getByText("SN")).toBeInTheDocument();
    unsafe.unmount();

    const { container } = render(
      <UserAvatar name="Sara Nabil" avatarUrl="https://cdn.jadded.eg/gone.png" />
    );
    const image = container.querySelector("img");
    expect(image).not.toBeNull();
    fireEvent.error(image as HTMLImageElement);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("SN")).toBeInTheDocument();
  });

  it("applies the requested size", () => {
    render(<UserAvatar name="Ahmed Ali" size="lg" />);
    expect(screen.getByRole("img", { name: "Ahmed Ali" })).toHaveClass(
      "size-20",
      "rounded-full"
    );
  });
});
