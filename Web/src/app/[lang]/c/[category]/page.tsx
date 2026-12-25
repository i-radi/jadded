import {
  LandingPage,
  landingMetadata,
  type LandingProps,
} from "@/app/[lang]/c/landing-page";

export const generateMetadata = (props: LandingProps) => landingMetadata(props);

export default function Page(props: LandingProps) {
  return <LandingPage {...props} />;
}
