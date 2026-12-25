import {
  reportRequestError,
  startServerErrorReporting,
} from "@/lib/observability/server";

export async function register() {
  await startServerErrorReporting();
}

export const onRequestError = reportRequestError;
