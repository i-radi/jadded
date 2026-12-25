import { Suspense } from "react";
import { CompleteProfileForm } from "@/features/auth";
import { titleMetadata } from "@/lib/i18n/server";

export const generateMetadata = titleMetadata("page.completeProfile");

async function CompleteProfileContent({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string }>;
}) {
  const { redirect } = await searchParams;
  const safeRedirect =
    redirect && redirect.startsWith("/") && !redirect.startsWith("//")
      ? redirect
      : "/";

  return <CompleteProfileForm redirectTo={safeRedirect} />;
}

export default function CompleteProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string }>;
}) {
  return (
    <div className="container mx-auto flex min-h-[calc(100vh-8.5rem)] items-center justify-center px-4 py-12">
      <Suspense fallback={<CompleteProfileForm redirectTo="/" />}>
        <CompleteProfileContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
