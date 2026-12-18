import PageHeader from "../components/layout/PageHeader";
import GroundBookingSection from "../components/ground-booking/GroundBookingSection";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Online Cricket Ground & Slot Booking",
  description:
    "Check live turf availability, reserve cricket ground slots online, prevent double bookings, and track slot fee receipts in CST Sports MIS.",
  path: "/ground-booking",
  keywords: [
    "Online Cricket Ground Booking",
    "Cricket Ground Management Software",
    "Turf Pitch Slot Booking System",
    "Ground Rental Fee Management",
    "Cricket Net Practice Slot Booking",
    "Academy Ground Scheduling",
  ],
  ogTitle: "Online Cricket Ground & Slot Booking | CST Sports MIS",
  ogDescription:
    "Real-time ground availability, conflict-free turf slot booking, and instant fee tracking for cricket academies and clubs.",
  twitterTitle: "Cricket Ground & Slot Booking | CST Sports MIS",
  twitterDescription:
    "Reserve turf pitches and manage ground rental bookings seamlessly with CST Sports MIS.",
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
