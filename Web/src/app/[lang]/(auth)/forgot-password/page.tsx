import { Suspense } from "react";
import { ForgotPasswordForm } from "@/features/auth";
import { titleMetadata } from "@/lib/i18n/server";

export const generateMetadata = titleMetadata("page.forgotPassword");

type SearchParams = Promise<{ email?: string; intent?: string }>;

async function ForgotPasswordContent({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { email, intent } = await searchParams;

  return (
    <ForgotPasswordForm
      initialEmail={email?.trim() ?? ""}
      isSettingPassword={intent === "set-password"}
    />
  );
}

export default function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <div className="container mx-auto flex min-h-[calc(100vh-8.5rem)] items-center justify-center px-4 py-12">
      <Suspense fallback={<ForgotPasswordForm />}>
        <ForgotPasswordContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
