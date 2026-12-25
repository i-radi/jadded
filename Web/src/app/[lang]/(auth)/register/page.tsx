import { RegisterForm } from "@/features/auth";
import { titleMetadata } from "@/lib/i18n/server";

export const generateMetadata = titleMetadata("page.register");

export default function RegisterPage() {
  return (
    <div className="container mx-auto flex min-h-[calc(100vh-8.5rem)] items-center justify-center px-4 py-12">
      <RegisterForm />
    </div>
  );
}
