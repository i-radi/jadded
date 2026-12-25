import { LEGAL_ENTITY } from "@/content/legal/meta";
import type { LegalDocument } from "@/content/legal/types";

const entity = LEGAL_ENTITY.name ?? "[اسم الكيان القانوني — يُضاف لاحقاً]";
const address = LEGAL_ENTITY.address ?? "[العنوان المسجل — يُضاف لاحقاً]";

const document: LegalDocument = {
  title: "تواصل معنا",
  intro: "لأي سؤال أو مشكلة في إعلان أو طلب يخص بياناتك.",
  sections: [
    {
      id: "before",
      heading: "قبل أن تراسلنا",
      paragraphs: [
        "لمشكلة في إعلان أو بائع، زر الإبلاغ في الإعلان هو أسرع طريق. وفي الحالات الطارئة تواصل مع الشرطة.",
        "راسلنا من البريد المسجل في حسابك، ولا ترسل كلمات مرور أو أكواد تحقق أبداً.",
      ],
    },
    {
      id: "operator",
      heading: "الجهة المشغلة",
      paragraphs: [`${entity}، ${address}.`],
    },
  ],
};

export default document;
