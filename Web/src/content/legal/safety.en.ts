import type { LegalDocument } from "@/content/legal/types";

const document: LegalDocument = {
  title: "Safety Tips",
  intro: "Most deals go well. These habits protect you when one would not.",
  sections: [
    {
      id: "inspect",
      heading: "Before you pay",
      bullets: [
        "Inspect the item and test it yourself, connected to power or water where needed.",
        "Check it matches the photos, the video and the condition in the listing.",
        "Do not pay a deposit or transfer money before you have seen the item.",
        "A price far below the market is a warning sign.",
      ],
    },
    {
      id: "meet",
      heading: "Meeting",
      bullets: [
        "Meet in daylight and take someone with you.",
        "Tell a family member or friend where you are going.",
        "Leave if something feels wrong.",
      ],
    },
    {
      id: "codes",
      heading: "Codes and accounts",
      paragraphs: [
        "Never share a verification code (OTP), password or bank card details with a buyer, a seller or anyone claiming to be from Jadded. We never ask for your code.",
      ],
    },
    {
      id: "report",
      heading: "Report and block",
      paragraphs: [
        "Open the listing and use “Report” to tell us about a fake price, a false description or a scam. Use “Block seller” to stop seeing that person's listings; you can unblock them from your account. In an emergency contact the police first.",
      ],
    },
  ],
};

export default document;
