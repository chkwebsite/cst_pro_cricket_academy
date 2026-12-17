import PageHeader from "../components/layout/PageHeader";
import GroundBookingSection from "../components/ground-booking/GroundBookingSection";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Cricket Ground Slot Booking | Sports Club & Fee Management Software",
  description:
    "Online turf slot booking powered by CST Cricket Academy Management Software, Sports Club Management Software, and Sports Fee Management Software India — zero conflicts, real-time availability, and fee receipts.",
  path: "/ground-booking",
  keywords: [
    "Cricket Ground Management Software",
    "Turf Pitch Slot Booking System",
    "Online Cricket Ground Booking",
    "Cricket Ground Availability Calendar",
    "Cricket Net Practice Slot Management",
    "Ground Rental Fee Management",
    "Corporate Cricket Ground Booking",
    "Academy Ground Scheduling MIS",
  ],
  ogTitle:
    "Ground Booking & Slot Scheduling | Cricket Academy & Sports Club Management Software",
  ogDescription:
    "Reserve turf slots, avoid conflicts & track ground fee receipts with CST Cricket Academy Software India & Sports Fee Management Software.",
  twitterTitle:
    "Cricket Ground Booking | Sports Academy Management System India",
  twitterDescription:
    "Real-time ground slot booking integrated with Sports Club Management Software & Sports Fee Management Software.",
});

export default function GroundBookingPage() {
  return (
    <>
      <PageHeader
        title="Ground Booking"
        breadcrumbs={[{ label: "Home", href: "/" }]}
        current="Ground Booking"
      />
      <GroundBookingSection />
    </>
  );
}
