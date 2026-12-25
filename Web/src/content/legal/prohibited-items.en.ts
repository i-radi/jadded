import type { LegalDocument } from "@/content/legal/types";

const document: LegalDocument = {
  title: "Prohibited Items",
  intro:
    "Jadded is for used and new home goods only. Listings for the items below are rejected or removed, and the account may be banned.",
  sections: [
    {
      id: "scope",
      heading: "Not a home good",
      paragraphs: [
        "Anything that is not furniture, an appliance or another household item, including vehicles, property, services and jobs.",
      ],
    },
    {
      id: "banned",
      heading: "Never allowed",
      bullets: [
        "Stolen goods, or goods whose ownership you cannot show.",
        "Weapons, ammunition and explosives.",
        "Medicines and medical products.",
        "Food and drink.",
        "Animals.",
        "Recalled, damaged-beyond-safe-use or otherwise unsafe appliances.",
        "Gas cylinders.",
        "Counterfeit goods and imitations sold under a brand name.",
      ],
    },
    {
      id: "report",
      heading: "Seen one?",
      paragraphs: [
        "Use the report button on the listing. Do not buy it.",
      ],
    },
  ],
};

export default document;
