import { LEGAL_ENTITY } from "@/content/legal/meta";
import type { LegalDocument } from "@/content/legal/types";

const entity = LEGAL_ENTITY.name ?? "[legal entity name — to be added]";
const address = LEGAL_ENTITY.address ?? "[registered address — to be added]";

const document: LegalDocument = {
  title: "Contact Us",
  intro: "Questions, a problem with a listing, or a request about your data.",
  sections: [
    {
      id: "before",
      heading: "Before you write",
      paragraphs: [
        "For a problem with a listing or a seller, the report button on the listing is the fastest way. In an emergency contact the police.",
        "Write from the email address of your account and never send passwords or verification codes.",
      ],
    },
    {
      id: "operator",
      heading: "Operator",
      paragraphs: [`${entity}, ${address}.`],
    },
  ],
};

export default document;
