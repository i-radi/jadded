import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";

function location(path: string, signedIn: boolean) {
  const request = new NextRequest(`http://localhost:3000${path}`, {
    headers: signedIn ? { cookie: "app_access_token=jwt" } : {},
  });
  return proxy(request).headers.get("location");
}

describe("proxy: password pages", () => {
  it.each(["/forgot-password", "/reset-password"])(
    "treats %s like /login",
    (path) => {
      expect(location(path, false)).toBeNull();
      expect(location(path, true)).toBe("http://localhost:3000/");
      expect(location(`${path}?intent=set-password`, true)).toBeNull();
    }
  );
});
