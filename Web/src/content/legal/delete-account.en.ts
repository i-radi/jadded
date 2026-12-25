import type { LegalDocument } from "@/content/legal/types";

const document: LegalDocument = {
  title: "Delete your Jadded account",
  intro:
    "How to delete your account in the Jadded (جَدِّد) app or on the website, and what happens to your data. You can read this page without signing in.",
  sections: [
    {
      id: "app",
      heading: "In the Jadded app",
      paragraphs: [
        "Open Account, choose “Delete account” and confirm with your password, Google or Apple.",
      ],
    },
    {
      id: "web",
      heading: "On the website",
      paragraphs: [
        "Sign in, open “My Account” and choose “Delete My Account”, or use the button on this page once signed in. If you cannot sign in, use “Forgot password” on the sign-in page first.",
      ],
    },
    {
      id: "email",
      heading: "By email",
      paragraphs: [
        "If you still cannot, write to support from the email address registered on the account. We handle the request within 30 days.",
      ],
    },
    {
      id: "deleted",
      heading: "What is deleted",
      bullets: [
        "Your listings are removed from public view.",
        "Your photos, videos and uploaded files are deleted.",
        "Your name, email, phone and sign-in links are erased, and you are signed out everywhere.",
      ],
    },
    {
      id: "kept",
      heading: "What is kept, and for how long",
      bullets: [
        "Files of a listing with an open report: 30 days, then deleted.",
        "Error and job logs: 7 days.",
        "Expired sign-in tokens and codes: 30 days.",
        "Acceptance of the terms (version and time, no personal details) and the audit log of administrative actions: kept.",
        "Provider backups: according to each provider's own policy.",
      ],
    },
  ],
};

export default document;
