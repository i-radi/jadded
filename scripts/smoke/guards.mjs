// Pure decisions of the smoke test, kept apart so they can be tested without a network or a database.
import { createHash } from "node:crypto";

const PRODUCTION_DOMAIN = "jadded.eg";
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export class SmokeError extends Error {}

function parseUrl(value, name) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new SmokeError(`${name} is not a valid URL.`);
  }
  if (url.username || url.password) throw new SmokeError(`${name} must not contain credentials.`);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname))) {
    throw new SmokeError(`${name} must use https (http is allowed for localhost only).`);
  }
  return url;
}

const hostOf = (value) => {
  try {
    return new URL(value).hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return "";
  }
};

/** True when the URL is, or cannot be ruled out as, a production host. */
export function isProductionHost(url, env) {
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (host === PRODUCTION_DOMAIN || host.endsWith(`.${PRODUCTION_DOMAIN}`)) return true;
  const known = [env.PRODUCTION_API_URL, env.PRODUCTION_WEB_URL].map(hostOf).filter(Boolean);
  if (known.includes(host)) return true;
  // Without PRODUCTION_API_URL a Cloud Run host cannot be told apart from production.
  return !env.PRODUCTION_API_URL && host.endsWith(".run.app");
}

/** Decides where the run goes and how, or throws with the reason it must not run. */
export function resolvePlan(env) {
  const environment = env.SMOKE_ENVIRONMENT || "staging";
  if (!["qa", "staging", "production"].includes(environment)) {
    throw new SmokeError("SMOKE_ENVIRONMENT must be qa, staging or production.");
  }
  if (!env.SMOKE_API_URL) throw new SmokeError("The API base URL is missing (input api_url or SMOKE_API_URL).");

  const apiUrl = parseUrl(env.SMOKE_API_URL, "The API URL");
  const webUrl = env.SMOKE_WEB_URL ? parseUrl(env.SMOKE_WEB_URL, "The web URL") : null;
  const allowed = String(env.SMOKE_ALLOW_PRODUCTION).toLowerCase() === "true";
  const production =
    environment === "production" || [apiUrl, webUrl].some((url) => url && isProductionHost(url, env));
  if (production && !allowed) {
    throw new SmokeError("The target is production. Set allow_production to true if that is intended.");
  }

  if (!env.SMOKE_ADMIN_EMAIL || !env.SMOKE_ADMIN_PASSWORD) {
    throw new SmokeError("SMOKE_ADMIN_EMAIL and SMOKE_ADMIN_PASSWORD are required.");
  }

  let mode;
  if (env.SMOKE_DATABASE_URL) {
    if (production) throw new SmokeError("Full mode writes to the database and never runs against production.");
    if (!env.SMOKE_EMAIL_DOMAIN) throw new SmokeError("SMOKE_EMAIL_DOMAIN is required in full mode.");
    mode = "full";
  } else {
    if (!env.SMOKE_SELLER_EMAIL || !env.SMOKE_SELLER_PASSWORD) {
      throw new SmokeError("Set SMOKE_DATABASE_URL (full mode) or SMOKE_SELLER_EMAIL and SMOKE_SELLER_PASSWORD.");
    }
    mode = "account";
  }

  const base = apiUrl.href.replace(/\/+$/, "").replace(/\/api$/, "");
  return { mode, production, apiBase: base, webUrl: webUrl ? webUrl.href : null };
}

/** The same form as EmailOtpService.ComputeHash in the API. */
export function otpHash(userId, code, purpose = "register_email") {
  return createHash("sha256")
    .update(`${userId.replaceAll("-", "").toLowerCase()}:email:${purpose}:${code}`, "utf8")
    .digest("hex");
}

/** A value for every required attribute of a category's schema. */
export function requiredAttributes(schemaJson) {
  const fields = JSON.parse(schemaJson || "{}").fields ?? [];
  const samples = { number: 1, boolean: false };
  return Object.fromEntries(
    fields.filter((f) => f.required).map((f) => [f.key, samples[f.type] ?? f.options?.[0]?.value ?? f.options?.[0] ?? "Smoke"]),
  );
}
