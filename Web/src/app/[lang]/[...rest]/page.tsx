import { notFound } from "next/navigation";

/** Any unknown path gets the localised not-found page inside the root layout. */
export default function UnknownPage() {
  notFound();
}
