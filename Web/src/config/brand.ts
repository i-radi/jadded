import { env } from "@/config/env";

/**
 * Centralized Visual Identity & Brand Configuration.
 * Edit this file alongside `src/app/globals.css` (color & radius tokens)
 * to rebrand the entire application for a new business or client.
 */
export const brandConfig = {
  name: env.NEXT_PUBLIC_APP_NAME,
  arabicName: "جَدِّد",
  tagline: "جدّد بيتك.. من بيت لبيت",
  taglineEn: "Upgrade your home, home to home",
  description:
    "جَدِّد (Jadded) — سوق مصري للأجهزة الكهربائية ومستلزمات البيت من بيت لبيت بوضوح وشفافية.",
  defaultCurrency: "EGP",
  defaultLocale: "ar-EG",
  logo: {
    /** Set to a path in /public (e.g. "/logo.svg") to replace the default icon badge */
    imageUrl: "/logo.svg" as string | null,
    alt: env.NEXT_PUBLIC_APP_NAME,
  },
  footerLinks: [
    { label: "الرئيسية", href: "/" },
    { label: "نصائح الأمان", href: "/safety" },
    { label: "الشروط والأحكام", href: "/terms" },
    { label: "سياسة الخصوصية", href: "/privacy" },
    { label: "حذف الحساب", href: "/delete-account" },
  ],
} as const;
