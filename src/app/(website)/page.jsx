import HeroSection from "./components/home/HeroSection";
import StatsSection from "./components/home/StatsSection";
import AssociateAcademiesSection from "./components/home/AssociateAcademiesSection";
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
import { createWebsiteMetadata } from "./components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: {
    absolute:
      "CST Cricket Academy Management Software | Sports Academy Management System India",
  },
  description:
    "Launch your academy on CST Sports — India's trusted Cricket Academy Software India & Sports Academy Management System. All-in-one Cricket Academy Management Software, Sports Club Management Software, and Sports Fee Management Software for admissions, 12-month fees, ground booking, matches & tournaments.",
  path: "/",
  keywords: [
    "Cricket Academy MIS",
    "Register Cricket Academy Online",
    "Cricket Academy ERP Software",
    "Player Management Software",
    "Cricket Match Management",
    "Cricket Tournament Management",
    "Cricket Ground Management",
    "Multi Branch Cricket Academy Software",
    "Cricket Academy Free Trial SaaS",
    "CST Sports",
  ],
  ogTitle:
    "CST Cricket Academy Management Software | Sports Club & Fee Management System India",
  ogDescription:
    "India's leading Cricket Academy Management Software, Sports Academy Management System, Sports Club Management Software, and Sports Fee Management Software in one unified cloud platform.",
  twitterTitle:
    "CST Cricket Academy Management Software | Sports Academy Management System India",
  twitterDescription:
    "Cricket Academy Software India for player admissions, Sports Fee Management Software, Sports Club Management Software, ground slots, matches & tournaments.",
});

export default function HomePage() {
  return (
    <>
      {/* Hero Section */}
      <HeroSection />

      {/* Stats Counter Section & Ticker */}
      <StatsSection />

      {/* Associate Academies Section */}
      <AssociateAcademiesSection />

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
