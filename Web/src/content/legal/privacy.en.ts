import { EMAIL_PROVIDER, LEGAL_ENTITY } from "@/content/legal/meta";
import type { LegalDocument } from "@/content/legal/types";

const entity = LEGAL_ENTITY.name ?? "[legal entity name — to be added]";
const email =
  EMAIL_PROVIDER ?? "Resend or an SMTP email service [to be confirmed]";

const document: LegalDocument = {
  title: "Privacy Policy",
  intro: `This page explains what ${entity} collects through Jadded, why, who processes it and how long we keep it.`,
  sections: [
    {
      id: "data",
      heading: "What we collect",
      bullets: [
        "Account: name, email, password hash, phone number, account type, showroom name, photo or avatar, language and district.",
        "Sign in with Google or Apple: the account identifier and email they send us.",
        "What you post and do: listings, photos and video, favourites, reports, blocks, waitlist contact details and, only once payments are opened, payment proofs.",
        "Phone requests: a record of which signed-in user asked to see a seller's number or WhatsApp link.",
        "View counting: a salted hash of your IP address and browser, kept for 24 hours.",
        "Campaign data: campaign (UTM) values, the referring site and the first page you opened.",
        "Technical: your IP address and browser while handling requests and in error logs, a push notification token from the app, and when you accepted these terms and which version.",
      ],
    },
    {
      id: "visibility",
      heading: "Who sees your phone number",
      paragraphs: [
        "Visitors who are not signed in never see your phone number or WhatsApp link. A seller's number is shown to signed-in buyers when they ask for it.",
      ],
    },
    {
      id: "purpose",
      heading: "Why we use it",
      paragraphs: [
        "To run your account, show listings, connect buyers and sellers, send codes and notices, stop abuse and fraud, fix errors, understand which campaigns work and meet legal duties.",
      ],
    },
    {
      id: "processors",
      heading: "Companies that process data for us",
      bullets: [
        "Neon: database.",
        "Google Cloud: hosting, logs, secrets and scheduled jobs.",
        "Cloudflare R2: photos, video and payment proofs.",
        `Email: ${email}.`,
        "Meta WhatsApp Cloud API: verification codes.",
        "Google Sign-In and Apple: signing in.",
        "Expo push notifications, with Google (FCM) and Apple (APNs).",
        "Google Analytics 4, Meta Pixel and Microsoft Clarity: measurement, only after you accept.",
        "Sentry: technical error reports.",
      ],
      paragraphs: ["Your data is processed outside Egypt."],
    },
    {
      id: "tracking",
      heading: "Campaigns, measurement and error reports",
      paragraphs: [
        "If you arrive from an ad or campaign link, we keep the campaign (UTM) values, the referring site and the first page you opened in your browser for 90 days, and attach them to your account if you sign up. This happens even if you decline measurement tools.",
        "Google Analytics, Meta Pixel and Microsoft Clarity run only after you accept. They measure page visits and how the site is used, including Clarity session replays. We do not send them your name, email or phone number. You can change your choice at any time with the “Privacy choices” link in the footer; data already sent stays with those companies. Your choice is remembered for 180 days.",
        "If something breaks, we send a technical error report to Sentry so we can fix it, with no cookies, session replay, name, email or phone number. This happens even if you decline measurement tools.",
      ],
    },
    {
      id: "retention",
      heading: "How long we keep it",
      bullets: [
        "Account data: until you delete your account.",
        "Files after deletion: removed by an hourly job, or 30 days later if a listing has an open report.",
        "Listing video: removed about 7 days after the listing is sold or expires; at the next run when rejected or deleted; after 30 days when taken down or reported; after 24 hours if never attached to a listing.",
        "Error and job logs: 7 days.",
        "Expired sign-in tokens and codes: 30 days.",
        "View markers: 24 hours.",
        "Campaign data in your browser: 90 days. Consent choice: 180 days.",
        "Acceptance of the terms (version and time) is kept after deletion as proof; it holds no personal details.",
        "Audit log of administrative actions: kept and not deleted.",
        "Provider backups: according to each provider's own policy.",
      ],
    },
    {
      id: "rights",
      heading: "Your rights",
      paragraphs: [
        "You can see and correct your details in your account, delete your account, change your tracking choice and ask us for a copy, correction or deletion of your data. See the Delete Account and Contact pages.",
      ],
    },
  ],
};

export default document;
