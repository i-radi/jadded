import { Suspense } from "react";
import { VerifyEmailForm } from "@/features/auth";
import { titleMetadata } from "@/lib/i18n/server";

export const generateMetadata = titleMetadata("page.verifyEmail");

async function VerifyEmailContent({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; cooldown?: string; redirect?: string }>;
}) {
  const { email, cooldown, redirect } = await searchParams;
  const safeRedirect =
    redirect && redirect.startsWith("/") && !redirect.startsWith("//")
      ? redirect
      : "/";
  const parsedCooldown = cooldown ? Number(cooldown) : 0;
  const safeCooldown =
    Number.isFinite(parsedCooldown) && parsedCooldown > 0
      ? Math.floor(parsedCooldown)
      : 0;

  return (
    <VerifyEmailForm
      initialEmail={email?.trim() ?? ""}
      initialCooldownSeconds={safeCooldown}
      redirectTo={safeRedirect}
    />
  );
}

export default function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; cooldown?: string; redirect?: string }>;
}) {
  return (
    <div className="container mx-auto flex min-h-[calc(100vh-8.5rem)] items-center justify-center px-4 py-12">
      <Suspense fallback={<VerifyEmailForm />}>
        <VerifyEmailContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
