import type { LegalDocument } from "@/content/legal/types";

const document: LegalDocument = {
  title: "About Jadded",
  intro:
    "Jadded (جَدِّد) is an Egyptian marketplace for home appliances and household goods, from home to home.",
  sections: [
    {
      id: "what",
      heading: "What it is",
      paragraphs: [
        "A place to sell what your home no longer needs and to find good items nearby, with clear condition grades, real photos and merchants clearly marked.",
      ],
    },
    {
      id: "how",
      heading: "How it works",
      bullets: [
        "Browse freely; sign in to contact a seller.",
        "Post a listing with its real condition and photos.",
        "Meet, inspect and agree directly with each other.",
      ],
    },
    {
      id: "not",
      heading: "What we are not",
      paragraphs: [
        "Jadded does not sell, deliver, take payment for or guarantee the items.",
      ],
    },
  ],
};

export default document;
