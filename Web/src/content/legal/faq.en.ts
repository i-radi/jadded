import type { LegalDocument } from "@/content/legal/types";

const document: LegalDocument = {
  title: "Frequently Asked Questions",
  intro: "Short answers to the questions we expect most.",
  sections: [
    {
      id: "cost",
      heading: "Does it cost anything?",
      paragraphs: [
        "Posting within the free limit costs nothing. If paid plans are opened, prices are shown before you pay.",
      ],
    },
    {
      id: "duration",
      heading: "How long does my listing stay?",
      paragraphs: [
        "30 days. You can renew it from “My Listings” and mark it as sold at any time.",
      ],
    },
    {
      id: "review",
      heading: "Why is my listing under review?",
      paragraphs: [
        "Some listings are checked before they appear. If changes are needed you will see the reason in “My Listings”.",
      ],
    },
    {
      id: "payment",
      heading: "Does Jadded handle payment or delivery?",
      paragraphs: ["No. You agree and complete them with the other person."],
    },
    {
      id: "scam",
      heading: "What if something looks like a scam?",
      paragraphs: [
        "Do not pay. Report the listing and block the seller. See the Safety Tips page.",
      ],
    },
    {
      id: "delete",
      heading: "How do I delete my account?",
      paragraphs: ["See the Delete Account page."],
    },
  ],
};

export default document;
