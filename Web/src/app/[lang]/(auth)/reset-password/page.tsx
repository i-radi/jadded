import { Suspense } from "react";
import { ResetPasswordForm } from "@/features/auth";
import { titleMetadata } from "@/lib/i18n/server";

export const generateMetadata = titleMetadata("page.resetPassword");

type SearchParams = Promise<{
  email?: string;
  cooldown?: string;
  intent?: string;
}>;

async function ResetPasswordContent({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { email, cooldown, intent } = await searchParams;
  const parsedCooldown = cooldown ? Number(cooldown) : 0;
  const safeCooldown =
    Number.isFinite(parsedCooldown) && parsedCooldown > 0
      ? Math.floor(parsedCooldown)
      : 0;

  return (
    <ResetPasswordForm
      initialEmail={email?.trim() ?? ""}
      initialCooldownSeconds={safeCooldown}
      isSettingPassword={intent === "set-password"}
    />
  );
}

export default function ResetPasswordPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <div className="container mx-auto flex min-h-[calc(100vh-8.5rem)] items-center justify-center px-4 py-12">
      <Suspense fallback={<ResetPasswordForm />}>
        <ResetPasswordContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
