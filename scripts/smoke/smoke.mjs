// On-demand smoke test of a deployed API (STORY-062): create a listing, approve it, reveal the contact,
// clean up. Never prints passwords, tokens, codes or connection strings.
import { randomInt, randomUUID } from "node:crypto";
import { SmokeError, otpHash, requiredAttributes, resolvePlan } from "./guards.mjs";

// The smallest valid PNG: one transparent pixel.
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const env = process.env;
const step = (text) => console.log(`- ${text}`);

async function call(plan, method, path, { token, body, form, expect = [200] } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers["Content-Type"] = "application/json";
  const response = await fetch(`${plan.apiBase}${path}`, {
    method,
    headers,
    body: form ?? (body ? JSON.stringify(body) : undefined),
    signal: AbortSignal.timeout(60_000),
  });
  const payload = await response.json().catch(() => null);
  if (!expect.includes(response.status)) {
    const code = payload?.error?.code ?? "no error code";
    throw new SmokeError(`${method} ${path} answered ${response.status} (${code}).`);
  }
  return { status: response.status, data: payload?.data, code: payload?.error?.code };
}

const login = async (plan, email, password) =>
  (await call(plan, "POST", "/api/auth/login", { body: { email, password } })).data.accessToken;

async function register(plan, termsVersion) {
  const { default: pg } = await import("pg");
  const email = `smoke+${Date.now()}-${randomInt(1e6)}@${env.SMOKE_EMAIL_DOMAIN}`;
  const password = `Sm0ke!${randomUUID()}`;
  const account = { email, password, userId: null };

  for (let attempt = 0; ; attempt++) {
    const phoneNumber = `010${String(randomInt(1e8)).padStart(8, "0")}`;
    const result = await call(plan, "POST", "/api/auth/register", {
      body: { fullName: "Smoke Test", email, password, phoneNumber, accountType: "Individual", acceptedTermsVersion: termsVersion },
      expect: [201, 409],
    });
    if (result.status === 201) break;
    if (result.code !== "PHONE_ALREADY_IN_USE" || attempt >= 2) {
      throw new SmokeError(`Registration was refused (${result.code}).`);
    }
  }

  const code = String(randomInt(1e6)).padStart(6, "0");
  const client = new pg.Client({ connectionString: env.SMOKE_DATABASE_URL });
  await client.connect();
  try {
    const user = await client.query("select id from public.users where email = $1 and is_deleted = false", [email]);
    if (user.rowCount !== 1) throw new SmokeError("The new account is not in SMOKE_DATABASE_URL; is it the API's database?");
    account.userId = user.rows[0].id;
    const updated = await client.query(
      "update public.otp_codes set code_hash = $1 where user_id = $2 and purpose = 'register_email' and consumed_at is null",
      [otpHash(account.userId, code), account.userId],
    );
    if (updated.rowCount < 1) throw new SmokeError("No pending verification code was found for the new account.");
  } finally {
    await client.end();
  }

  const verified = await call(plan, "POST", "/api/auth/email-otp/verify", { body: { email, code } });
  account.token = verified.data.accessToken;
  return account;
}

async function createListing(plan, token) {
  const categories = (await call(plan, "GET", "/api/categories")).data;
  const category = categories.flatMap((c) => c.subcategories ?? [])[0] ?? categories[0];
  const governorates = (await call(plan, "GET", "/api/geo/active")).data;
  const district = governorates.flatMap((g) => g.districts ?? []).find((d) => d.isActive);
  if (!category || !district) throw new SmokeError("No category or active district to create a listing in.");

  const form = new FormData();
  for (let i = 0; i < 3; i++) form.append("files", new Blob([PIXEL], { type: "image/png" }), `smoke-${i}.png`);
  const photos = (await call(plan, "POST", "/api/listings/media", { token, form, expect: [200, 201] })).data.files;

  return (
    await call(plan, "POST", "/api/listings", {
      token,
      expect: [200, 201],
      body: {
        categoryId: category.id,
        districtId: district.id,
        title: `[SMOKE] ${new Date().toISOString()}`,
        description: "Automated smoke test listing. It is removed at the end of the run.",
        priceEgp: Math.ceil(Number(category.minAllowedPriceEgp) || 0) + 100,
        isNegotiable: false,
        condition: "UsedGood",
        defectDescription: null,
        hasDelivery: false,
        attributesJson: JSON.stringify(requiredAttributes(category.attributeSchemaJson)),
        photos: photos.map((p, i) => ({ ...p, isCover: i === 0 })),
      },
    })
  ).data;
}

async function main() {
  const plan = resolvePlan(env);
  console.log(`Smoke test in ${plan.mode} mode against ${new URL(plan.apiBase).host}.`);
  if (plan.mode === "account") console.log("Registration is skipped in account mode.");

  const config = (await call(plan, "GET", "/api/config/public")).data;
  if (plan.webUrl) {
    const web = await fetch(plan.webUrl, { signal: AbortSignal.timeout(60_000) });
    if (!web.ok) throw new SmokeError(`The web page answered ${web.status}.`);
    step("web page answers");
  }

  const admin = await login(plan, env.SMOKE_ADMIN_EMAIL, env.SMOKE_ADMIN_PASSWORD);
  step("admin signed in");

  let seller = null;
  let listingId = null;
  let failure = null;
  try {
    if (plan.mode === "full") {
      seller = await register(plan, config.termsVersion);
      step("account registered and verified");
    } else {
      seller = { token: await login(plan, env.SMOKE_SELLER_EMAIL, env.SMOKE_SELLER_PASSWORD) };
      step("seller signed in");
    }

    const listing = await createListing(plan, seller.token);
    listingId = listing.id;
    step(`listing ${listingId} created`);

    // A low price may be approved automatically.
    if (listing.status === "PendingReview") {
      await call(plan, "POST", `/api/admin/listings/moderation/${listingId}/approve`, { token: admin, body: {} });
      step("listing approved");
    }

    await call(plan, "GET", `/api/listings/${listingId}`);
    step("listing is public");
    const contact = await call(plan, "POST", `/api/listings/${listingId}/contact-reveal`, {
      token: admin,
      body: { channel: "Phone" },
    });
    if (!contact.data?.phoneNumber) throw new SmokeError("The contact reveal returned no phone number.");
    step("contact revealed");
  } catch (error) {
    failure = error;
  } finally {
    try {
      if (plan.mode === "full" && seller?.token) {
        await call(plan, "DELETE", "/api/auth/me", { token: seller.token, body: { password: seller.password } });
        step("account deleted");
      } else if (plan.mode === "account" && listingId) {
        await call(plan, "DELETE", `/api/listings/${listingId}`, { token: seller.token });
        step("listing deleted");
      }
    } catch (error) {
      console.error(`Cleanup failed; left behind: listing ${listingId ?? "none"}, user ${seller?.userId ?? "seller account"}. ${error.message}`);
      process.exitCode = 1;
    }
  }

  if (failure) throw failure;
  if (!process.exitCode) console.log("Smoke test passed.");
}

main().catch((error) => {
  // Only messages written here are safe to print; anything else is reduced to its type.
  console.error(error instanceof SmokeError ? error.message : `Unexpected ${error.name}${error.code ? ` (${error.code})` : ""}.`);
  process.exitCode = 1;
});
