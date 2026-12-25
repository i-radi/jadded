import assert from "node:assert/strict";
import { test } from "node:test";
import { SmokeError, otpHash, requiredAttributes, resolvePlan } from "./guards.mjs";

const account = {
  SMOKE_API_URL: "https://api.staging.example.com",
  SMOKE_ADMIN_EMAIL: "a@example.com",
  SMOKE_ADMIN_PASSWORD: "x",
  SMOKE_SELLER_EMAIL: "s@example.com",
  SMOKE_SELLER_PASSWORD: "y",
  PRODUCTION_API_URL: "https://jadded-api-123.us-east1.run.app",
};
const full = { ...account, SMOKE_DATABASE_URL: "postgres://db", SMOKE_EMAIL_DOMAIN: "example.com" };

const refused = (env, pattern) => assert.throws(() => resolvePlan(env), (e) => e instanceof SmokeError && pattern.test(e.message));

test("picks the mode from the database URL", () => {
  assert.equal(resolvePlan(account).mode, "account");
  assert.equal(resolvePlan(full).mode, "full");
});

test("refuses production hosts unless allow_production is true", () => {
  for (const SMOKE_API_URL of ["https://api.jadded.eg", "https://jadded.eg./api", account.PRODUCTION_API_URL]) {
    refused({ ...account, SMOKE_API_URL }, /production/);
    assert.equal(resolvePlan({ ...account, SMOKE_API_URL, SMOKE_ALLOW_PRODUCTION: "true" }).production, true);
  }
  refused({ ...account, SMOKE_WEB_URL: "https://www.jadded.eg" }, /production/);
  refused({ ...account, SMOKE_ENVIRONMENT: "production" }, /production/);
});

test("treats any Cloud Run host as production while PRODUCTION_API_URL is unknown", () => {
  refused({ ...account, PRODUCTION_API_URL: "", SMOKE_API_URL: "https://x.run.app" }, /production/);
  assert.equal(resolvePlan({ ...account, SMOKE_API_URL: "https://qa-api.run.app" }).production, false);
});

test("never runs full mode against production", () => {
  refused({ ...full, SMOKE_API_URL: "https://api.jadded.eg", SMOKE_ALLOW_PRODUCTION: "true" }, /Full mode/);
});

test("rejects plain http, embedded credentials and missing settings", () => {
  refused({ ...account, SMOKE_API_URL: "http://api.staging.example.com" }, /https/);
  refused({ ...account, SMOKE_API_URL: "https://u:p@api.staging.example.com" }, /credentials/);
  refused({ ...account, SMOKE_API_URL: "" }, /missing/);
  refused({ ...account, SMOKE_SELLER_PASSWORD: "" }, /SMOKE_SELLER/);
  refused({ ...account, SMOKE_ADMIN_EMAIL: "" }, /SMOKE_ADMIN/);
  refused({ ...account, SMOKE_ENVIRONMENT: "dev" }, /SMOKE_ENVIRONMENT/);
  assert.equal(resolvePlan({ ...account, SMOKE_API_URL: "http://localhost:5000/api/" }).apiBase, "http://localhost:5000");
});

test("hashes a code the way the API does", () => {
  // SHA-256 of "00000000000000000000000000000001:email:register_email:123456".
  assert.equal(
    otpHash("00000000-0000-0000-0000-000000000001", "123456"),
    "638a1aaaa2f298a49cba723e2615d0a1fb6e9c40d1e2970c6b38c0d2bd647618",
  );
});

test("fills only the required attributes", () => {
  const schema = JSON.stringify({ fields: [{ key: "brand", type: "text", required: true }, { key: "age", type: "number" }] });
  assert.deepEqual(requiredAttributes(schema), { brand: "Smoke" });
  assert.deepEqual(requiredAttributes(""), {});
});
