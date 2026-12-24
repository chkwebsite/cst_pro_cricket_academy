import PageHeader from "../components/layout/PageHeader";
import GroundBookingSection from "../components/ground-booking/GroundBookingSection";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Cricket Ground Management & Online Slot Booking System",
  description:
    "Check live turf pitch availability, reserve cricket ground slots online, prevent double bookings across academies, and track venue fees in CST Sports Ground Management.",
  path: "/ground-booking",
  keywords: [
    "Ground Management",
    "Cricket Ground Management",
    "Online Cricket Ground Booking",
    "Cricket MIS",
    "Academy Ground Scheduling",
    "Match Fee Management",
  ],
  ogTitle: "Cricket Ground Management & Online Slot Booking | CST Sports MIS",
  ogDescription:
    "Real-time ground availability, conflict-free own and external ground booking, and instant fee tracking for cricket academies.",
  twitterTitle: "Cricket Ground Management & Slot Booking | CST Sports MIS",
  twitterDescription:
    "Reserve turf pitches and manage conflict-free ground rental bookings seamlessly with CST Sports MIS.",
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
