import { startErrorReporting } from "@/lib/observability/client";

// Error reporting sets no cookies and records no session, so it does not wait
// for the tracking consent.
void startErrorReporting();
