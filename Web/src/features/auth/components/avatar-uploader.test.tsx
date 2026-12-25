import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const postMock = vi.fn();
const deleteMock = vi.fn();

vi.mock("@/lib/api/http-client", () => ({
  apiClient: {
    get: vi.fn(),
    post: (...args: unknown[]) => postMock(...args),
    put: vi.fn(),
    patch: vi.fn(),
    delete: (...args: unknown[]) => deleteMock(...args),
  },
  authHttpClient: { get: vi.fn(), post: vi.fn() },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const toastSuccess = vi.fn();
vi.mock("sonner", () => ({
  toast: { success: (...args: unknown[]) => toastSuccess(...args), error: vi.fn() },
}));

const compressMock = vi.fn();
vi.mock("@/lib/images/compress-image", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/images/compress-image")>()),
  compressImage: (file: File) => compressMock(file),
}));

import { authKeys } from "@/features/auth/api/auth-api";
import { AvatarUploader } from "@/features/auth/components/avatar-uploader";
import { AppError } from "@/lib/errors/app-error";
import {
  ImageProcessingError,
  MAX_IMAGE_INPUT_BYTES,
} from "@/lib/images/compress-image";
import { ar } from "@/lib/i18n";
import type { AuthUser } from "@/types/common";

const USER: AuthUser = {
  id: "u-1",
  fullName: "Ahmed Ali",
  email: "ahmed@example.com",
  roles: ["User"],
  avatarUrl: null,
};

function setup(avatarUrl: string | null = null) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  queryClient.setQueryData(authKeys.me(), { ...USER, avatarUrl });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const view = render(
    <AvatarUploader name={USER.fullName} avatarUrl={avatarUrl} />,
    { wrapper }
  );
  const input = view.container.querySelector(
    'input[type="file"]'
  ) as HTMLInputElement;
  return { queryClient, input, ...view };
}

function makeFile(type: string, size: number, name = "me.png"): File {
  const file = new File(["x"], name, { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
}

describe("AvatarUploader (account avatar upload flow)", () => {
  beforeEach(() => {
    postMock.mockReset();
    deleteMock.mockReset();
    toastSuccess.mockReset();
    compressMock.mockReset();
    compressMock.mockImplementation(async (file: File) => file);
  });

  it("lets the visitor pick any picture", () => {
    const { input } = setup();
    expect(input).toHaveAttribute("accept", "image/*");
    expect(
      screen.queryByRole("button", { name: ar["account.avatarRemove"] })
    ).not.toBeInTheDocument();
  });

  it("uploads the picked file as multipart field `file` and updates the cached user", async () => {
    const updated = { ...USER, avatarUrl: "/api/auth/avatars/u1/new.png" };
    postMock.mockResolvedValue(updated);
    const { input, queryClient } = setup();
    const file = makeFile("image/png", 2048);

    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledTimes(1));
    expect(postMock).toHaveBeenCalledTimes(1);
    const [path, body] = postMock.mock.calls[0] as [string, FormData];
    expect(path).toBe("/auth/me/avatar");
    expect(body).toBeInstanceOf(FormData);
    expect(body.get("file")).toBe(file);
    expect(queryClient.getQueryData(authKeys.me())).toEqual(updated);
    expect(toastSuccess).toHaveBeenCalledWith(ar["toast.avatarUpdated"]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("uploads the compressed copy, not the picked original", async () => {
    postMock.mockResolvedValue({ ...USER });
    const small = makeFile("image/jpeg", 500, "me.jpg");
    compressMock.mockResolvedValue(small);
    const { input } = setup();

    fireEvent.change(input, {
      target: { files: [makeFile("image/png", 8 * 1024 * 1024)] },
    });

    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(1));
    expect((postMock.mock.calls[0]?.[1] as FormData).get("file")).toBe(small);
  });

  it("explains a picture the browser cannot open", async () => {
    compressMock.mockRejectedValue(new ImageProcessingError("unreadable"));
    const { input } = setup();

    fireEvent.change(input, {
      target: { files: [makeFile("image/heic", 100, "me.heic")] },
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      ar["err.imageUnreadable"]
    );
    expect(postMock).not.toHaveBeenCalled();
  });

  it("rejects a file above the sanity cap without calling the API", () => {
    const { input } = setup();

    fireEvent.change(input, {
      target: { files: [makeFile("image/jpeg", MAX_IMAGE_INPUT_BYTES + 1)] },
    });

    expect(screen.getByRole("alert")).toHaveTextContent(ar["err.imageTooLarge"]);
    expect(postMock).not.toHaveBeenCalled();
  });

  it("rejects an unsupported type on the client without calling the API", () => {
    const { input } = setup();

    fireEvent.change(input, {
      target: { files: [makeFile("application/pdf", 100, "me.pdf")] },
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      ar["err.imageNotImage"]
    );
    expect(postMock).not.toHaveBeenCalled();
  });

  it.each([
    ["INVALID_FILE_TYPE", "err.invalidFileType"],
    ["FILE_TOO_LARGE", "err.fileTooLarge"],
  ] as const)(
    "maps the API error %s to its translated message",
    async (apiCode, key) => {
      postMock.mockRejectedValue(
        new AppError({
          message: "server message",
          code: "VALIDATION_ERROR",
          apiCode,
          status: 422,
        })
      );
      const { input, queryClient } = setup();

      fireEvent.change(input, {
        target: { files: [makeFile("image/png", 100)] },
      });

      expect(await screen.findByRole("alert")).toHaveTextContent(ar[key]);
      expect(toastSuccess).not.toHaveBeenCalled();
      expect(queryClient.getQueryData<AuthUser>(authKeys.me())?.avatarUrl).toBeNull();
    }
  );

  it("shows a loading state while the upload is in flight", async () => {
    let resolveUpload: (user: AuthUser) => void = () => {};
    postMock.mockReturnValue(
      new Promise<AuthUser>((resolve) => {
        resolveUpload = resolve;
      })
    );
    const { input } = setup();

    fireEvent.change(input, { target: { files: [makeFile("image/png", 100)] } });

    const busyButton = await screen.findByRole("button", {
      name: ar["account.avatarUploading"],
    });
    expect(busyButton).toBeDisabled();

    resolveUpload({ ...USER, avatarUrl: "https://cdn.jadded.eg/a.png" });
    expect(
      await screen.findByRole("button", { name: ar["account.avatarChange"] })
    ).toBeEnabled();
  });

  it("removes the photo and clears it from the cached user", async () => {
    deleteMock.mockResolvedValue({ ...USER, avatarUrl: null });
    const { queryClient } = setup("https://cdn.jadded.eg/a.png");

    fireEvent.click(
      screen.getByRole("button", { name: ar["account.avatarRemove"] })
    );

    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith(ar["toast.avatarRemoved"])
    );
    expect(deleteMock).toHaveBeenCalledWith("/auth/me/avatar");
    expect(queryClient.getQueryData<AuthUser>(authKeys.me())?.avatarUrl).toBeNull();
  });
});
