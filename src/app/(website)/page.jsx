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

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in";

export const metadata = {
  title: {
    absolute: "CST Cricket Academy Management System (MIS) | Register & Manage Your Cricket Academy",
  },
  description:
    "Launch and manage your cricket academy with CST Sports Cloud MIS. Start a 1-month free trial to handle academy registration, player admissions, 12-month fee tracking, ground bookings, matches, and tournaments.",
  keywords: [
    "Cricket Academy Management System",
    "Cricket Academy MIS",
    "Register Cricket Academy Online",
    "Cricket Academy ERP Software",
    "Player Management Software",
    "Cricket Fee Management System",
    "Cricket Match Management",
    "Cricket Tournament Management",
    "Cricket Ground Management",
    "Coach and Batch Scheduling",
    "Multi Branch Cricket Academy Software",
    "Cricket Academy Free Trial SaaS",
    "CST Sports",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: siteUrl,
    title: "CST Cricket Academy Management System (MIS) | All-in-One Cricket Academy Platform",
    description:
      "Register your cricket academy in minutes and manage players, batches, attendance, fee collections, ground slots, live match scorecards, and tournaments on one cloud MIS.",
    images: [
      {
        url: "/images/website/CSTCricketAcademyLogo.png",
        width: 1200,
        height: 630,
        alt: "CST Cricket Academy Management System (MIS)",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "CST Cricket Academy Management System (MIS) | Register & Manage Your Academy",
    description:
      "Cloud MIS for cricket academies: player admissions, fee matrix, coach & batch scheduling, ground management, live match scoring, and tournament fixtures.",
    images: ["/images/website/CSTCricketAcademyLogo.png"],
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
