import { LEGAL_ENTITY } from "@/content/legal/meta";
import type { LegalDocument } from "@/content/legal/types";

const entity = LEGAL_ENTITY.name ?? "[legal entity name — to be added]";
const address = LEGAL_ENTITY.address ?? "[registered address — to be added]";

const document: LegalDocument = {
  title: "Terms and Conditions",
  intro:
    "These terms apply when you use the Jadded website or app. By creating an account you accept them together with the Privacy Policy.",
  sections: [
    {
      id: "operator",
      heading: "Who runs Jadded",
      paragraphs: [`Jadded is operated by ${entity}, ${address}.`],
    },
    {
      id: "eligibility",
      heading: "Who may use it",
      paragraphs: [
        "You must be at least 18 years old. Give correct information, keep your password and verification codes to yourself, and use only your own account.",
      ],
    },
    {
      id: "role",
      heading: "What Jadded does and does not do",
      paragraphs: [
        "Jadded only connects buyers and sellers of home goods in Egypt. We are not the seller or the buyer and we are not a party to your deal.",
        "We do not take payment for goods, deliver them, inspect them or guarantee them. Price, inspection, payment and handover are agreed and carried out between the two of you.",
      ],
    },
    {
      id: "seller",
      heading: "If you sell",
      bullets: [
        "Sell only things you own or are allowed to sell.",
        "Describe the real condition, including every fault, and use real photos and video of the item itself.",
        "Set a real price and mark the listing as sold once it is gone.",
        "Answer buyers honestly. You are responsible for what you sell.",
      ],
    },
    {
      id: "limits",
      heading: "Listing limits and duration",
      paragraphs: [
        "Free accounts have a limit on active listings (currently 5 for individuals and 3 for merchants). A listing stays live for 30 days and can then be renewed. We may change these limits and will show the current ones in the app.",
      ],
    },
    {
      id: "moderation",
      heading: "Moderation, removal and bans",
      paragraphs: [
        "Listings may be reviewed before or after they appear. We may reject, hide or take down a listing, remove a video or photo, limit an account or ban it when it breaks these terms or the law, or when enough users report it. You can write to us if you think we made a mistake.",
      ],
    },
    {
      id: "merchants",
      heading: "Merchants",
      paragraphs: [
        "If you sell as a business you must use a merchant account. Merchant listings carry the «تاجر» (merchant) badge. We may change an account to merchant when its activity is commercial. A verified badge means we checked some details; it is not a guarantee.",
      ],
    },
    {
      id: "content",
      heading: "Your content",
      paragraphs: [
        "Your photos, video and text remain yours. You give Jadded a free, non-exclusive licence to store, show, resize and share them to run and promote the service, for as long as they are on Jadded. You confirm you have the right to post them.",
      ],
    },
    {
      id: "liability",
      heading: "Responsibility",
      paragraphs: [
        "The service is provided as it is. As far as the law allows, we are not responsible for loss arising from a deal between users, from content users post, or from the service being unavailable. Nothing here removes rights the law gives you.",
      ],
    },
    {
      id: "changes",
      heading: "Changes and leaving",
      paragraphs: [
        "If we make a material change we will ask you to accept the new version. You can stop using Jadded and delete your account at any time.",
      ],
    },
    {
      id: "law",
      heading: "Governing law",
      paragraphs: [
        "These terms are governed by the laws of the Arab Republic of Egypt, and the Egyptian courts are competent to hear disputes about them.",
      ],
    },
  ],
};

export default document;
