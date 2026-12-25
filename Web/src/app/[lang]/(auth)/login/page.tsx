import { Suspense } from "react";
import { LoginForm } from "@/features/auth";
import { titleMetadata } from "@/lib/i18n/server";

export const generateMetadata = titleMetadata("page.login");

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string }>;
}) {
  const { redirect } = await searchParams;
  const safeRedirect =
    redirect && redirect.startsWith("/") && !redirect.startsWith("//")
      ? redirect
      : "/";

  return <LoginForm redirectTo={safeRedirect} />;
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string }>;
}) {
  return (
    <div className="container mx-auto flex min-h-[calc(100vh-8.5rem)] items-center justify-center px-4 py-12">
      <Suspense fallback={<LoginForm redirectTo="/" />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
