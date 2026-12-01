import { CustomCursor } from "@/components/animation/custom-cursor";
import { LandingMotion } from "@/components/animation/landing-motion";
import { Hero } from "@/components/landing/hero";
import {
  DocTypesMarquee,
  Faq,
  FinalCta,
  HowItWorks,
  Journeys,
  RelaySection,
  ScrollMarquee,
  Security,
  Stats,
} from "@/components/landing/sections";

/** Landing page : tout le concept doit être compris en 3 secondes. */
export default function HomePage() {
  return (
    <LandingMotion>
      <CustomCursor />
      <Hero />
      <DocTypesMarquee />
      <HowItWorks />
      <Journeys />
      <ScrollMarquee />
      <Security />
      <RelaySection />
      <Stats />
      <Faq />
      <FinalCta />
    </LandingMotion>
  );
}
