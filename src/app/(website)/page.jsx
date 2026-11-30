import HeroSection from "./components/home/HeroSection";
import StatsSection from "./components/home/StatsSection";
import HowToCreateAcademySection from "./components/home/HowToCreateAcademySection";
import AboutSection from "./components/home/AboutSection";
import ProgramsSection from "./components/home/ProgramsSection";
import WhyChooseUsSection from "./components/home/WhyChooseUsSection";
import HomeMatchesSection from "./components/home/HomeMatchesSection";
import BranchesSection from "./components/home/BranchesSection";
import CoachesSection from "./components/home/CoachesSection";
import GallerySection from "./components/home/GallerySection";
import TestimonialsSection from "./components/home/TestimonialsSection";
import AdmissionStepsSection from "./components/home/AdmissionStepsSection";
import FaqSection from "./components/home/FaqSection";
import CtaSection from "./components/home/CtaSection";

export const metadata = {
  title: "CST Cricket Academy | Premier Cricket Academy & Professional Coaching",
  description:
    "Welcome to CST Cricket Academy. State-of-the-art turf pitches, bowling machines, BCCI-certified coaches, and comprehensive cricket training programs for youth, juniors, and seniors.",
  keywords: [
    "Cricket Academy",
    "Best Cricket Academy",
    "Cricket Coaching Near Me",
    "Professional Cricket Training",
    "Turf Pitch Cricket Academy",
    "Junior Cricket Academy",
    "Cricket Batting Coaching",
    "Fast Bowling Masterclass",
    "Cricket Ground Rental",
    "Cricket Academy Admissions",
  ],
  openGraph: {
    title: "CST Cricket Academy | Premier Cricket Academy & Professional Coaching",
    description:
      "State-of-the-art turf pitches, bowling machines, BCCI-certified coaches, and comprehensive cricket training programs.",
    url: process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in",
  },
};

export default function HomePage() {
  return (
    <>
      {/* Hero Section */}
      <HeroSection />

      {/* Stats Counter Section & Ticker */}
      <StatsSection />

      {/* How to Create Academy Section */}
      <HowToCreateAcademySection />

      {/* About Section */}
      <AboutSection />

      {/* Coaching Programs Section */}
      <ProgramsSection />

      {/* Why Choose Us / Features Section */}
      <WhyChooseUsSection />

      {/* Matches & Events Preview Section */}
      <HomeMatchesSection />

      {/* Our Branches Section */}
      <BranchesSection />

      {/* Coaches Section */}
      <CoachesSection />

      {/* Gallery Section */}
      <GallerySection />

      {/* Testimonials Section */}
      <TestimonialsSection />

      {/* How to Join / 3 Steps Section */}
      <AdmissionStepsSection />

      {/* FAQ Section */}
      <FaqSection />

      {/* Call to Action Section */}
      <CtaSection />
    </>
  );
}
