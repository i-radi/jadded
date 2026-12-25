// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockEnv = vi.hoisted(() => ({}) as Record<string, string | undefined>);

vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));
vi.mock("@/config/env", () => ({ env: mockEnv }));

import { GET as appleGet } from "@/app/.well-known/apple-app-site-association/route";
import { GET as androidGet } from "@/app/.well-known/assetlinks.json/route";

describe(".well-known files", () => {
  beforeEach(() => {
    for (const key of Object.keys(mockEnv)) delete mockEnv[key];
  });

  it.each([
    ["nothing set", {}],
    ["only the first of each pair", { APPLE_TEAM_ID: "T", ANDROID_PACKAGE_NAME: "p" }],
    ["only the second", { IOS_BUNDLE_ID: "b", ANDROID_CERT_SHA256: "AA" }],
    ["a blank fingerprint list", { ANDROID_PACKAGE_NAME: "p", ANDROID_CERT_SHA256: " , " }],
  ])("answers 404 with %s", async (_name, variables) => {
    Object.assign(mockEnv, variables);
    expect((await appleGet()).status).toBe(404);
    expect((await androidGet()).status).toBe(404);
  });

  it("serves the Apple association as JSON", async () => {
    Object.assign(mockEnv, { APPLE_TEAM_ID: "TEAM1", IOS_BUNDLE_ID: "eg.jadded.app" });

    const response = await appleGet();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/json");
    const body = await response.json();
    expect(body.applinks.details[0]).toEqual({
      appIDs: ["TEAM1.eg.jadded.app"],
      components: [{ "/": "/listings/*" }],
      appID: "TEAM1.eg.jadded.app",
      paths: ["/listings/*"],
    });
  });

  it("serves asset links with every fingerprint", async () => {
    Object.assign(mockEnv, {
      ANDROID_PACKAGE_NAME: "eg.jadded.app",
      ANDROID_CERT_SHA256: "AA:BB, CC:DD",
    });

    const response = await androidGet();

    expect(response.headers.get("Content-Type")).toBe("application/json");
    expect(await response.json()).toEqual([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: "eg.jadded.app",
          sha256_cert_fingerprints: ["AA:BB", "CC:DD"],
        },
      },
    ]);
  });
});
